/* 顔だけの比較ページ(face-studio.html)を撮る。開発サーバーを先に起動
     node tools/visual-capture/face-studio.mjs <出力フォルダ> "<職>:<顔>:<向き>:<表情>:<追加の指定>" …   例: archer:new:q45:neutral:hair=0&lines=1 */
import { chromium } from 'playwright';
import fs from 'fs';
const [OUT, ...SHOTS] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1240, height: 900 } });
page.on('pageerror', e => console.error(e.message));
for (const s of SHOTS) {
  const [char, face, view, expr = 'neutral', more = ''] = s.split(':');
  await page.goto(`${process.env.VC_BASE || 'http://localhost:5173/'}face-studio.html?char=${char}&face=${face}&view=${view}&expr=${expr}&${more}`);
  await page.waitForFunction(k => document.documentElement.dataset.ready === k, `${char}:${face}:${view}:${expr}`, { timeout: 20000 });
  await page.waitForTimeout(400);
  await page.locator('#views').screenshot({ path: `${OUT}/${char}-${face}-${view}-${expr}${more ? '-' + more.replace(/[^a-z0-9]+/gi, '') : ''}.png` });
}
await b.close();
