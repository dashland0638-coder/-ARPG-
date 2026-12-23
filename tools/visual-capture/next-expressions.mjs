/* CHARACTER-REBUILD-010: 新世代(E)の 9 表情の一覧を PNG で保存する。使い方: node tools/visual-capture/next-expressions.mjs <出力.png>
   (vite の開発サーバーが要る。VC_BASE で変更) */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2];
if (!OUT) throw new Error('usage: next-expressions.mjs OUT.png');
const b = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 900 } });
await p.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await p.goto((process.env.VC_BASE || 'http://localhost:5173/') + '?dev=1&body=sheet&costume=next&fp=expressions');
await p.waitForFunction(() => document.documentElement.dataset.expressionSheet === 'ready', null, { timeout: 70000 });
const u = await p.evaluate(() => document.querySelector('#face-preview .fp-sheet canvas').toDataURL('image/png'));
fs.writeFileSync(OUT, Buffer.from(u.split(',')[1], 'base64'));
await b.close();
