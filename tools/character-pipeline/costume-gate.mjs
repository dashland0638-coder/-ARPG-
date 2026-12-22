/* CHARACTER-REBUILD-003: 剣士の衣装の再構築の品質ゲートを 1 回で回す(計画 .ai/reports/CHARACTER-REBUILD-002-plan.md §4)。
   ゲームのコードと出荷の GLB は変えない。ゲーム内の確認は、出荷の GLB の要求をブラウザの中だけで候補の GLB に差し替える
   (trial-costume-shots.mjs / trial-surface-diag.mjs と同じ方法)。

   回すもの(各ゲートの道具は既存のもの):
     G2 立体感      measure_proportions.py(首から上の頭身、高さ別の幅・奥行き)
     G4 メッシュ品質 surface_audit.py(LOD0・LOD1)
     G5 内側への透け surface_audit.py の高さ別の表面積(LOD1 ≥ LOD0 の 80%)+ trial-surface-diag.mjs と
                    trial-diag-sheet.py(体の内側に透ける輪郭線の割合)
     G6 モーション   pose_check.py(姿勢の画像)+ trial-costume-shots.mjs(ゲーム内の 4 方向と 待機・歩行・走行・攻撃・回避・被弾)
     G7 性能        GLB の実測(三角形・Material・テクスチャ・容量を character-costume.js の予算と比べる)+
                    trial-costume-shots.mjs の計測(844×390・DPR 2・CPU 4 倍遅く。主人公の三角形・描画回数・描画時間)
     G0 回帰        --unit の時だけ npm run test:unit
   G1(設定画との並べ比べ)と G3(層の重なり)は Blender の道具(tools/blender/rebuild/)と Reviewer の目で判定する。
   数値だけで合格にしない: この道具は「閾値の外れ」を出すだけで、最終の判定は画像と Reviewer。

   使い方:
     node tools/character-pipeline/costume-gate.mjs --glb art/characters/warrior/rebuild/warrior_main.glb \
          --label rebuild --out DIR [--baseline DIR/baseline.json] [--no-game] [--unit]
     --id ID: ビルドの id(既定 warrior_main。warrior_wm4 = white_mesh_4 の再利用の試作)。
     --body sheet: 設定画の体の候補(build_character.py --body sheet の出力。部品名 warrior_main_sheet_*)。
     G2 の頭身は首から上の測り方を使わず(設定画ではフードの襟が首を隠し、最も細い所が顎になる)、頭頂 2.64 m を見る。
     頭の大きさは G1 の重ね合わせ(髪の頂・顎)で見る。ゲーム内(G5 の輪郭・G6/G7 の撮影)は --no-game と合わせる
     (設定画の体はゲームではまだ衣装を付けない: CHARACTER-REBUILD-004-C K8 まで)
     --glb を省くと出荷中の GLB(基準を取る時)。開発サーバーが動いていなければ vite を起動して、終わったら止める
     (中断・例外の時も止める)。SF_BLENDER_PY に bpy の入った Python を指定する。
   終了コード: 閾値の外れ・道具の失敗が 1 つでもあれば 1。
   書くもの: DIR/<label>-gate.json(各ゲートの値・閾値・合否)、DIR/<label>-gate.md(表)、各道具の出力(DIR/<label>/...) */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const has = k => process.argv.includes(k);
const SHIP = 'public/models/characters/warrior/warrior_main.glb';
const BODY = arg('--body', null);
if (BODY && BODY !== 'sheet') { console.error('--body: only "sheet"'); process.exit(2); }
if (BODY && !has('--no-game')) { console.error('--body sheet needs --no-game (the sheet body wears no costume in the game before K8)'); process.exit(2); }
const ID = arg('--id', 'warrior_main');   // the build id (warrior_wm4: the white_mesh_4 reuse prototype)
const MESH = BODY ? `${ID}_${BODY}_body` : `${ID}_body`;
const SHEET_HAIR_TOP = 2.64;     // sheet-body.json frame B: the hair-mass top
const SHEET_AHOGE_TOP = 2.693;   // sheet-body.json: the ahoge's top
const GLB = arg('--glb', null);
const LABEL = arg('--label', GLB ? 'candidate' : 'v4');
const OUT = path.resolve(arg('--out', path.join(ROOT, '.ai/reports/img/CHARACTER-REBUILD-003/gate')));
const BASELINE = arg('--baseline', null);
const PY = process.env.SF_BLENDER_PY;      // the Python that has bpy (the Blender module), e.g. a venv with `pip install bpy`
if (!PY) { console.error('set SF_BLENDER_PY to a Python with bpy (docs/CHARACTER_PIPELINE.md)'); process.exit(2); }
const PORT = 5173;
const DIR = path.join(OUT, LABEL);
fs.mkdirSync(DIR, { recursive: true });
const glbPath = path.resolve(ROOT, GLB || SHIP);

const { MAIN_COSTUMES } = await import(pathToFileURL(path.join(ROOT, 'src/core/character-costume.js')).href);
const entry = MAIN_COSTUMES.warrior;
const B = entry.budget;

// thresholds (plan §4). Numbers that compare against the current model take the baseline when one is given
const T = {
  headRatio: [4.26 - 0.15, 4.26 + 0.15],
  dihedralMedianLod1: 10.0,
  foldsPerM2Lod1: 30.0,
  nonManifold: 0,
  outlineInsidePct: 3.0,
  lod1AreaShare: 0.8,
  playerTrisFactor: 1.2,
};

const results = { label: LABEL, body: BODY || 'current', glb: path.relative(ROOT, glbPath), time: new Date().toISOString(), gates: {}, failures: [] };
const check = (gate, name, value, ok, limit) => {
  (results.gates[gate] ||= []).push({ name, value, limit, pass: !!ok });
  if (!ok) results.failures.push(`${gate} ${name}: ${JSON.stringify(value)} (limit ${limit})`);
};

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  fs.appendFileSync(path.join(DIR, 'tools.log'), `\n$ ${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}\n`);
  if (r.status !== 0) throw new Error(`${path.basename(args[0] || cmd)} exited ${r.status}`);
  return r.stdout;
}
const lastJson = out => { const i = out.lastIndexOf('\n{'); return JSON.parse(out.slice(i >= 0 ? i + 1 : out.indexOf('{'))); };

// ---------------------------------------------------------------- G7: the GLB itself (static)
function readGlb(p) {
  const buf = fs.readFileSync(p);
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + len).toString('utf8'));
  const tris = {};
  for (const n of json.nodes.filter(n => n.mesh !== undefined)) {
    tris[n.name] = json.meshes[n.mesh].primitives.reduce((s, q) => s + json.accessors[q.indices].count / 3, 0);
  }
  const images = (json.images || []).map(im => {
    if (im.bufferView === undefined) throw new Error(`image ${im.uri || '?'} is not embedded (the game GLB embeds its atlas)`);
    const v = json.bufferViews[im.bufferView];
    const bin = buf.slice(20 + len + 8 + (v.byteOffset || 0), 20 + len + 8 + (v.byteOffset || 0) + v.byteLength);
    // PNG IHDR: width/height at 16/20; JPEG: read the SOF0/SOF2 marker
    if (bin.readUInt32BE(0) === 0x89504e47) return [bin.readUInt32BE(16), bin.readUInt32BE(20)];
    for (let i = 2; i < bin.length - 9;) {
      const m = bin.readUInt16BE(i), l = bin.readUInt16BE(i + 2);
      if (m === 0xffc0 || m === 0xffc2) return [bin.readUInt16BE(i + 7), bin.readUInt16BE(i + 5)];
      i += 2 + l;
    }
    return [0, 0];
  });
  return { bytes: buf.length, tris, materials: (json.materials || []).length, meshes: Object.keys(tris).length, images };
}
let glb;
try {
  glb = readGlb(glbPath);
} catch (e) {
  console.error(`cannot read ${glbPath}: ${e.message}`);
  process.exit(1);
}
results.glb_stats = glb;
const body = glb.tris[MESH], l1 = glb.tris[MESH + '_LOD1'], l2 = glb.tris[MESH + '_LOD2'];
const wpn = glb.tris[entry.weaponNode];
check('G7', 'LOD0 tris (body + weapon)', body + wpn, body + wpn <= B.tris, B.tris);
check('G7', 'LOD1 tris', l1, l1 <= B.lod1Tris, B.lod1Tris);
check('G7', 'LOD2 tris', l2, l2 <= B.lod2Tris, B.lod2Tris);
check('G7', 'materials', glb.materials, glb.materials === B.materials, B.materials);
check('G7', 'meshes', glb.meshes, glb.meshes === B.meshes, B.meshes);
check('G7', 'texture max side', Math.max(0, ...glb.images.flat()), Math.max(0, ...glb.images.flat()) <= B.textureMax, B.textureMax);
check('G7', 'GLB bytes', glb.bytes, glb.bytes <= B.bytes, B.bytes);
const inGame = l1 + 2 * l2 + 3 * wpn;
check('G7', 'in-game tris of one character (LOD1 + 2 x LOD2 + 3 x weapon)', inGame, inGame <= 35000, 35000);

// ---------------------------------------------------------------- Blender: G2 / G4 / G5 area / G6 poses
const blend = (script, args) => run(PY, [path.join(ROOT, 'tools/blender/external', script), ...args]);
try {
  const prop = lastJson(blend('measure_proportions.py', [glbPath]));
  const p = Object.values(prop)[0];
  results.proportions = p;
  // the hair-mass top (ahoge not counted: CHARACTER-REBUILD-004-C §1, sheet-body.json), measured in the GLB with the
  // row-width rule (measure_proportions.py); an ahoge, when the hair has one, is checked as its own item
  if (BODY) {
    check('G2', 'hair-mass top (m)', p.hair_mass_top, Math.abs(p.hair_mass_top - SHEET_HAIR_TOP) <= 0.02, `${SHEET_HAIR_TOP} +-0.02`);
    if (p.ahoge_top !== null) check('G2', 'ahoge top (m)', p.ahoge_top, Math.abs(p.ahoge_top - SHEET_AHOGE_TOP) <= 0.02, `${SHEET_AHOGE_TOP} +-0.02`);
  }
  else check('G2', 'head ratio (neck-up measure)', p.head_ratio_neck, p.head_ratio_neck >= T.headRatio[0] && p.head_ratio_neck <= T.headRatio[1], `${T.headRatio[0].toFixed(2)}..${T.headRatio[1].toFixed(2)}`);
} catch (e) { results.failures.push(`G2 measure_proportions: ${e.message}`); }

try {
  const auditPath = path.join(DIR, 'surface-audit.json');
  blend('surface_audit.py', [auditPath, glbPath]);
  const audit = Object.values(JSON.parse(fs.readFileSync(auditPath, 'utf8')))[0].meshes;
  const a0 = audit[MESH], a1 = audit[MESH + '_LOD1'];
  results.audit = { lod0: a0, lod1: a1 };
  check('G4', 'LOD1 dihedral median (deg)', a1.dihedral_median_deg, a1.dihedral_median_deg <= T.dihedralMedianLod1, T.dihedralMedianLod1);
  check('G4', 'LOD1 folds > 60 deg per m2', a1.folds_per_m2, a1.folds_per_m2 <= T.foldsPerM2Lod1, T.foldsPerM2Lod1);
  check('G4', 'LOD0 non-manifold edges', a0.non_manifold_edges, a0.non_manifold_edges <= T.nonManifold, T.nonManifold);
  check('G4', 'LOD1 non-manifold edges', a1.non_manifold_edges, a1.non_manifold_edges <= T.nonManifold, T.nonManifold);
  let base = null;
  if (BASELINE) base = JSON.parse(fs.readFileSync(BASELINE, 'utf8')).audit;
  for (const [k, a] of [['LOD0', a0], ['LOD1', a1]]) {
    const ref = base ? base[k.toLowerCase()].loop_normals_against_face : null;
    check('G4', `${k} loop normals against the face`, a.loop_normals_against_face, ref == null || a.loop_normals_against_face <= ref, ref == null ? 'baseline (recorded)' : ref);
  }
  for (const [z, area0] of Object.entries(a0.area_by_z_m2)) {
    const area1 = a1.area_by_z_m2[z] || 0;
    const share = +(area1 / area0).toFixed(2);
    // a band with almost no surface (< 0.05 m2, e.g. above the hair) has no shape to lose: it passes
    check('G5', `LOD1 / LOD0 surface area, band ${z} m`, share, area0 < 0.05 || share >= T.lod1AreaShare, `${T.lod1AreaShare} (bands < 0.05 m2 skipped)`);
  }
} catch (e) { results.failures.push(`G4/G5 surface_audit: ${e.message}`); }

try {
  run(PY, [path.join(ROOT, 'tools/blender/external/pose_check.py'), path.join(DIR, 'pose'), glbPath]);
  results.pose_images = fs.readdirSync(path.join(DIR, 'pose')).map(f => path.relative(ROOT, path.join(DIR, 'pose', f)));
} catch (e) { results.failures.push(`G6 pose_check: ${e.message}`); }

// ---------------------------------------------------------------- game: G5 outline / G6 motion / G7 perf
async function serverUp() { try { const r = await fetch(`http://localhost:${PORT}/`); return r.ok; } catch { return false; } }
if (!has('--no-game')) {
  let vite = null;
  const stopVite = () => { if (vite) { try { process.kill(-vite.pid); } catch { /* already gone */ } vite = null; } };
  process.on('SIGINT', () => { stopVite(); process.exit(130); });
  process.on('SIGTERM', () => { stopVite(); process.exit(143); });
  process.on('uncaughtException', e => { stopVite(); console.error(e); process.exit(1); });
  if (!(await serverUp())) {
    vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true });
    for (let i = 0; i < 60 && !(await serverUp()); i++) await new Promise(r => setTimeout(r, 1000));
    if (!(await serverUp())) results.failures.push(`game: the dev server did not start on port ${PORT}`);
  }
  const glbArgs = GLB ? ['--glb', glbPath] : [];
  try {
    const diagDir = path.join(DIR, 'diag');
    run('node', [path.join(ROOT, 'tools/character-pipeline/trial-surface-diag.mjs'), '--label', LABEL, ...glbArgs, '--out', diagDir]);
    run('python3', [path.join(ROOT, 'tools/character-pipeline/trial-diag-sheet.py'), diagDir, LABEL]);
    const d = JSON.parse(fs.readFileSync(path.join(diagDir, 'diag-results.json'), 'utf8'))[LABEL];
    results.outline = d.outline;
    check('G5', 'outline seen inside the silhouette (%)', d.outline.outline_inside_pct_of_interior, d.outline.outline_inside_pct_of_interior <= T.outlineInsidePct, T.outlineInsidePct);
  } catch (e) { results.failures.push(`G5 in-game outline: ${e.message}`); }
  try {
    const shotDir = path.join(DIR, 'shots');
    run('node', [path.join(ROOT, 'tools/character-pipeline/trial-costume-shots.mjs'), '--label', LABEL, ...glbArgs, '--out', shotDir]);
    const s = JSON.parse(fs.readFileSync(path.join(shotDir, `${LABEL}.json`), 'utf8'));
    results.game = { status: s.status, active: s.active, failed: s.failed, perf: s.perf, errors: s.errors, shots: s.shots };
    check('G6', 'costume active in game', s.active, !!s.active && !s.failed, 'GLB costume shown');
    check('G6', 'page errors', s.errors.length, s.errors.length === 0, 0);
    const base = BASELINE ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')).game : null;
    if (base) {
      check('G7', 'draw calls per frame', s.perf.frame.calls, s.perf.frame.calls <= base.perf.frame.calls, base.perf.frame.calls);
      const lim = Math.round(base.perf.playerTris * T.playerTrisFactor);
      check('G7', 'player triangles at game distance', s.perf.playerTris, s.perf.playerTris <= lim, lim);
    } else {
      check('G7', 'draw calls per frame', s.perf.frame.calls, true, 'baseline (recorded)');
      check('G7', 'player triangles at game distance', s.perf.playerTris, true, 'baseline (recorded)');
    }
    check('G7', 'frame time ms (CPU 4x slower, 30-frame mean; recorded)', s.perf.frame.ms, true, 'recorded');
  } catch (e) { results.failures.push(`G6/G7 in-game shots: ${e.message}`); }
  stopVite();
}

if (has('--unit')) {
  const r = spawnSync('npm', ['run', 'test:unit', '--silent'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  const m = /# fail (\d+)/.exec(r.stdout + r.stderr), p = /# pass (\d+)/.exec(r.stdout + r.stderr);
  check('G0', 'unit tests failed', m ? +m[1] : null, r.status === 0 && m && +m[1] === 0, 0);
  results.unit = { pass: p ? +p[1] : null, fail: m ? +m[1] : null, exit: r.status };
}

// small contact sheets for the report (the raw PNGs stay out of git: .gitignore)
const SHEET_PY = `
import sys, os, glob
from PIL import Image
out, files = sys.argv[1], sys.argv[2:]
ims = [Image.open(f).convert('RGB') for f in files if os.path.exists(f)]
if ims:
    h = 360
    ims = [i.resize((max(1, i.width * h // i.height), h)) for i in ims]
    c = Image.new('RGB', (sum(i.width for i in ims), h), (30, 30, 34))
    x = 0
    for i in ims:
        c.paste(i, (x, 0)); x += i.width
    c.save(out, quality=80)
`;
const order = ['front', 'q45', 'side', 'back', 'idle', 'walk', 'run', 'attack', 'dodge', 'hit'];
try {
  run('python3', ['-c', SHEET_PY, path.join(OUT, `${LABEL}-shots.jpg`), ...order.map(o => path.join(DIR, 'shots', `${LABEL}-${o}-close.png`))]);
  run('python3', ['-c', SHEET_PY, path.join(OUT, `${LABEL}-pose.jpg`), ...['pose-front.png', 'pose-side.png'].map(f => path.join(DIR, 'pose', f))]);
} catch (e) { results.failures.push(`contact sheets: ${e.message}`); }

results.pass = results.failures.length === 0;
fs.writeFileSync(path.join(OUT, `${LABEL}-gate.json`), JSON.stringify(results, null, 1));
const md = [`# costume gate: ${LABEL}`, '', `GLB: \`${results.glb}\` (${results.time})`, '',
  '| gate | item | value | limit | pass |', '|---|---|---|---|---|',
  ...Object.entries(results.gates).flatMap(([g, rows]) => rows.map(r => `| ${g} | ${r.name} | ${JSON.stringify(r.value)} | ${r.limit} | ${r.pass ? '✓' : '✗'} |`)),
  '', results.failures.length ? `Failures:\n${results.failures.map(f => `- ${f}`).join('\n')}` : 'No threshold failures (images still need review: G1, G3, G6 poses).', ''];
fs.writeFileSync(path.join(OUT, `${LABEL}-gate.md`), md.join('\n'));
console.log(JSON.stringify({ label: LABEL, pass: results.pass, failures: results.failures }));
process.exitCode = results.pass ? 0 : 1;
