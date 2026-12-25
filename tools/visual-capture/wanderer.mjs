/* 影の旅人は職の一覧に無い。剣士で始めてから、ゲームの交代の処理(switchProtagonist)で切り替える。
   SWITCH = 連結したコードの末尾に足す 1 行、card = 選ぶ札の職、become = 切り替え(影の旅人でなければ何もしない) */
export const SWITCH = '\n;window.__become = switchProtagonist;';
export const card = c => c === 'wanderer' ? 'warrior' : c;
export async function become(page, c) {
  if (c !== 'wanderer') return;
  await page.evaluate(() => window.__become({ classKey: 'wanderer', gender: 'male', personality: 'cool', name: '影の旅人' }, true));
  await page.waitForTimeout(400);
}
