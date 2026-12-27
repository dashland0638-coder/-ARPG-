/* 上達の見返り(GXR-002-10・DEC-073)。

   見切り・隙への一撃・体幹崩しが決まったことを、文字でなく、敵の体勢・音・光で伝え、必殺ゲージを多く渡す。
   ここは「何にいくつ渡すか」「続けて出し過ぎないか」だけを決める(THREE / state に触れない)。
   ダメージ・体幹・無敵の時間は変えない。

     gauge … 必殺ゲージ(満タン 100)。その一撃の通常の分(+3 / 決め +6)とは別に足す
     color … 光の色。敵の予兆(赤〜橙)と混ざらない、白・淡い青・淡い金だけ
     always … 光の数の上限に数えない
     size  … 輪と閃光の大きさ(1 = 半径 1.2m)
     flinch … 敵の体勢の崩れ(見た目だけ。en.flinch に足す) */
export const SKILL_REWARD = Object.freeze({
  dodge:    Object.freeze({ gauge: 12, always: true, color: 0x6fe0ff, deep: 0x1256b8, size: 2.2, flinch: 1.2 }),   // 見切り(引きつけた回避)。専用の大きな光(deep = 床に負けない縁の色)
  brace:    Object.freeze({ gauge: 12, always: true, color: 0xffe6b0, size: 1.1, flinch: 1.0 }),   // 受け流し・パリィ
  counter:  Object.freeze({ gauge: 8,  color: 0xe4f4ff, size: 1.2, flinch: 0.6 }),   // 見切り・受け流しの直後の反撃
  push:     Object.freeze({ gauge: 10, always: true, color: 0xfff0b4, size: 1.6, flinch: 1.5 }),   // 剣士の押し勝ち(core/break-attack.js)
  windup:   Object.freeze({ gauge: 3,  color: 0xfff4cf, size: 1.0, flinch: 0.6 }),   // 振りかぶりを叩いた
  recovery: Object.freeze({ gauge: 2,  color: 0xfff4cf, size: 0.6, flinch: 0.3 }),   // 振り抜いた直後を叩いた
  break:    Object.freeze({ gauge: 13, always: true, color: 0xffffff, size: 1.5, flinch: 0 }),     // 体幹を崩した(以前は 8)
  breakBoss: Object.freeze({ gauge: 16, always: true, color: 0xffffff, size: 2.4, flinch: 0 }),
});

// 同じ敵の隙への見返りは、この秒数に 1 回。手数の多い職が 1 回の隙で何度も貯めない
export const PUNISH_REPEAT_SEC = 0.8;
// 光は、この秒数に LIGHT_MAX 個まで(範囲攻撃で何体に当てても画面を覆わない)。ゲージと体勢は減らさない
export const LIGHT_WINDOW_SEC = 0.25;
export const LIGHT_MAX = 2;

/* 一撃の見返り。1 発につき 1 つだけ(重なったら強い方)。無ければ null */
export function hitRewardKind({ counterOpen, midWindup, postAttackRecovery } = {}) {
  if (counterOpen) return 'counter';
  if (midWindup) return 'windup';
  return postAttackRecovery ? 'recovery' : null;
}

/* paidAt = その敵に前に渡した時刻(無ければ undefined)。反撃(counter)は見切り 1 回につき 1 発なので制限しない */
export function canPayHit(kind, paidAt, now) {
  return kind === 'counter' || paidAt == null || now - paidAt >= PUNISH_REPEAT_SEC;
}

/* recent = 最近の光の時刻の配列(書き換える)。出してよければ記録して true */
export function admitLight(recent, now, always = false) {
  if (always) return true;   // 見切り・受け流し・体幹崩しは、ほかの光に押し出されない(1 回の成功に 1 つしか出ない)
  while (recent.length && (now - recent[0] >= LIGHT_WINDOW_SEC || recent[0] > now)) recent.shift();
  if (recent.length >= LIGHT_MAX) return false;
  recent.push(now);
  return true;
}
