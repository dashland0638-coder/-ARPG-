import { defineConfig } from 'vite';
import legacyConcat from './src/legacy/concat-plugin.js';
import pkg from './package.json' with { type: 'json' };
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* 公開時の commit(短い SHA)。メニューのバージョン表記と dist/version.json に入れ、
   実機で動いているビルドを見分ける(UI-002-H 追補 2)。GitHub Actions では GITHUB_SHA */
function buildId() {
  // PR のプレビュー(DEV-PREVIEW-001)は、PR の commit。pull_request_target の GITHUB_SHA は main の commit なので先に見る
  if (process.env.PREVIEW_SHA) return process.env.PREVIEW_SHA.slice(0, 7);
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try { return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().slice(0, 7); }
  catch { return 'unknown'; }
}

/* build のときだけ dist/version.json を出す。起動時に読み、古いビルドが動いていれば読み直す */
function versionFile(id) {
  return {
    name: 'soulforge-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: id }) + '\n' });
    },
  };
}

const IS_BUILD = process.argv.includes('build');

/* PR ごとの実機確認プレビュー(DEV-PREVIEW-001、src/core/dev-preview.js)。.github/workflows/deploy.yml が
   PREVIEW_PR・PREVIEW_SHA・PAGES_BASE を渡した時だけ、PR 番号と commit を埋め込み、base を /-ARPG-/pr/<N>/ にする。
   渡されなければ今まで通り(main の公開版・手元の開発) */
const PREVIEW = process.env.PREVIEW_PR
  ? { pr: Number(process.env.PREVIEW_PR), sha: String(process.env.PREVIEW_SHA || '') }
  : null;
const BUILD_ID = IS_BUILD ? buildId() : 'dev';

/* CHARACTER-REBUILD-004-G: 作業用の剣士 GLB(実機確認)。public/ には置かず(本番の資産へコピーしない)、
   PR のプレビュー(PREVIEW)の build と、手元の開発サーバーの時だけ dev-review/ に出す。
   main の公開版の dist には入らない。読み込みは ?dev=1&body=sheet&costume=review の時だけ(character-costume.js) */
const REVIEW_ASSETS = [
  /* localOnly = 比較が終わって採用済みのもの。手元の開発サーバーだけで見られる。PR のプレビューには入れない
     (全部で 43MB あり、プレビュー 1 つの上限 100MB = scripts/assemble-pages.mjs を超えて公開できなくなった) */
  { route: 'dev-review/warrior_wm4_sheet.glb', file: 'art/characters/warrior/review/warrior_wm4_sheet.glb' },
  { route: 'dev-review/warrior_hybrid_head.glb', file: 'art/characters/warrior/hybrid/warrior_hybrid_head.glb' },   // CHARACTER-REBUILD-006 C
  { route: 'dev-review/warrior_texface_head.glb', file: 'art/characters/warrior/texface/warrior_texface_head.glb' },   // CHARACTER-REBUILD-007 D
  // CHARACTER-FACE-REBUILD-001: 剣士・弓師・鷹の目・戦騎士・バーサーカー・魔法使い・魔導士・影の旅人・盗賊の作り直す前の顔(?dev=1&face=old)と、顔だけの比較ページ(face-studio.html)の頭・設定画
  // ENEMY-REBUILD-001: 道の敵とボス(比較中。?dev=1&foe=new)
  ...['road_foes', 'road_deep', 'road_stone'].map(n => ({ route: `dev-review/foes/${n}.glb`, file: `art/characters/foes/review/${n}.glb` })),
  ...['warrior_face_old', 'archer_face_old', 'hawkeye_face_old', 'warknight_face_old', 'berserker_face_old', 'mage_face_old', 'archmage_face_old', 'wanderer_face_old', 'rogue_face_old',
    // CHARACTER-HAIR-REBUILD-001: 9 キャラの作り直す前の髪(?dev=1&face=prev)
    ...['warrior', 'archer', 'hawkeye', 'warknight', 'berserker', 'mage', 'archmage', 'wanderer', 'rogue'].map(w => w + '_face_prev')].map(n => ({ localOnly: true, route: `dev-review/${n}.glb`, file: `art/characters/${n.split('_')[0]}/review/${n}.glb` })),
  ...['warrior/face_old.glb', 'warrior/face_new.glb', 'warrior/art-front.jpg', 'warrior/art-q45.jpg', 'warrior/art-side.jpg',
    'archer/face_old.glb', 'archer/face_new.glb', 'archer/art-front.jpg',
    'hawkeye/face_old.glb', 'hawkeye/face_new.glb', 'hawkeye/art-turn.jpg',
    'warknight/face_old.glb', 'warknight/face_new.glb', 'warknight/art-front.jpg',
    'berserker/face_old.glb', 'berserker/face_new.glb', 'berserker/art-front.jpg',
    'mage/face_old.glb', 'mage/face_new.glb', 'mage/art-front.jpg',
    'archmage/face_old.glb', 'archmage/face_new.glb', 'archmage/art-front.jpg',
    'wanderer/face_old.glb', 'wanderer/face_new.glb', 'wanderer/art-front.jpg',
    'rogue/face_old.glb', 'rogue/face_new.glb', 'rogue/art-front.jpg']
    .map(f => ({ route: 'dev-review/face/' + f, file: 'art/characters/' + f.replace('/', '/review/face/') })),
];
function devReviewAssets(enabled) {
  return {
    name: 'soulforge-dev-review-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '').split('?')[0].replace(/^\/+/, '');
        const a = REVIEW_ASSETS.find(x => x.route === path);
        if (!a) return next();
        try {
          const buf = readFileSync(fileURLToPath(new URL(a.file, import.meta.url)));
          res.setHeader('Content-Type', a.route.endsWith('.jpg') ? 'image/jpeg' : 'model/gltf-binary');
          res.setHeader('Cache-Control', 'no-store');
          res.end(buf);
        } catch (e) { res.statusCode = 404; res.end('missing ' + a.file); }
      });
    },
    generateBundle() {
      if (!enabled) return;
      for (const a of REVIEW_ASSETS) {
        if (a.localOnly) continue;
        this.emitFile({ type: 'asset', fileName: a.route,
          source: readFileSync(fileURLToPath(new URL(a.file, import.meta.url))) });
      }
    },
  };
}

// GitHub Pages serves a project site (not a user/org site or custom domain)
// from a /<repo-name>/ subpath, so every asset URL needs that prefix baked
// in at build time. Local dev (`npm run dev`) always serves from /, so this
// only matters for `npm run build`.
const REPO_NAME = '-ARPG-';

export default defineConfig({
  plugins: [legacyConcat(), versionFile(BUILD_ID), devReviewAssets(!!PREVIEW)],
  // メニュー下端のバージョン表記に使う。package.json を唯一の出所にして
  // 手書きの版番号が二重管理にならないようにしている
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(BUILD_ID),
    __PREVIEW__: JSON.stringify(PREVIEW),
  },
  base: process.env.PAGES_BASE || (process.env.NODE_ENV === 'production' ? `/${REPO_NAME}/` : '/'),
  server: {
    // host:true binds 0.0.0.0 instead of localhost, so an iPhone on the same
    // Wi-Fi can open http://<this-machine's-LAN-IP>:5173 during development
    host: true,
  },
  build: {
    outDir: 'dist',
    /* ページは 2 つ: ゲーム(index.html)と、テスト専用のホーム画面アプリの入口(test/index.html、
       TEST-PWA-ENTRY-001)。入口も Vite を通すので、参照は公開のサブパス(/-ARPG-/)へ書き換わる */
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        testapp: fileURLToPath(new URL('./test/index.html', import.meta.url)),
        ...(PREVIEW ? { facestudio: fileURLToPath(new URL('./face-studio.html', import.meta.url)) } : {}),   // 顔だけの比較。公開版には出さない
      },
    },
  },
  optimizeDeps: {
    // esbuild's dev-time dependency scanner resolves imports itself rather
    // than going through Vite's plugin pipeline, so it can't see
    // 'virtual:legacy-core' (only legacyConcat's resolveId/load can) and
    // logs a scan error even though the dev server itself serves it fine.
    // Excluding it here skips that doomed scan attempt.
    exclude: ['virtual:legacy-core'],
  },
});
