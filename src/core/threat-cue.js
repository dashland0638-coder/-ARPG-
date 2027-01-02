// 敵の攻撃の予兆を、型ごとの音で知らせる(GXR-008-5、DEC-112)
//
// 画面の外の敵は、どの型でも鳴らす(見えない攻撃に、音だけで反応できるように)。
// 画面の中の敵は床の印が見えているので、突進と大技だけを小さく鳴らす。
// 弾を撃つ敵は鳴らさない(弾そのものが見えて飛んでくる。Human 2026-12-27)。
// 敵の状態を読むだけで、AI・判定・時間には触れない。純粋関数(tests/unit/threat-cue.test.js)。

export const THREAT_RANGE = Object.freeze({ rush: 18, swing: 8, heavy: 16, drop: 12 });   // これより遠い予兆は、自分には届かない
export const THREAT_GAP_OFF = 0.14;    // 画面の外どうしの、最短の間隔(秒)
export const THREAT_GAP_ON = 0.5;      // 画面の中の最短の間隔。うるさくしない
export const THREAT_GAIN_ON = 0.4;     // 画面の中の大きさ(画面の外 = 1)
export const SCREEN_EDGE = 0.92;       // 画面の端ぎりぎりは「外」として扱う

/* いま予兆の最中なら型を返す: 'rush' 突進 / 'swing' 振り / 'heavy' 大技 / 'drop' 跳びかかり。予兆でなければ null。
   村の影(mirrorState)は、本体も写しも同じ 'swing'。音で本体を教えない(床の輪と同じ決まり) */
export function threatOf(en){
  if(!en || en.dead || en.dormant || en.dummy) return null;
  if(en.chargeState === 'telegraph') return en.hornLeap ? 'drop' : 'rush';
  if(en.lordState === 'windup' || en.capState === 'windup' || en.keeperState === 'windup') return 'heavy';
  if(en.abyssState === 'spikeTell') return 'heavy';
  if(en.servantState === 'windup') return en.guardBreak || en.isBoss ? 'heavy' : 'swing';
  if(en.mirrorState === 'windup' || en.abyssState === 'lashTell' || en.echoState === 'slashTell') return 'swing';
  if(en.jumpState === 'air') return 'drop';
  return null;
}

/* その敵の予兆には、もう専用の音がある(船長の鎖・館の主の 2 撃目・大角の唸り)。画面の中では重ねない */
export function hasOwnTell(en){
  return en.capState === 'windup' || en.hornLeap !== undefined ||
    (en.lordState === 'windup' && !!(en.lordChained || (en.lordVeil && en.lordVeil.up)));
}

/* カメラに映した位置(-1〜1)が画面の中か。z > 1 はカメラの後ろ */
export function onScreen(ndc){
  return !!ndc && ndc.z <= 1 && Math.abs(ndc.x) <= SCREEN_EDGE && Math.abs(ndc.y) <= SCREEN_EDGE;
}

/* 予兆が始まった瞬間に、鳴らすか・どの大きさか。last = {on, off}: それぞれ最後に鳴らした時刻。鳴らさない時は 0 */
export function threatGain({ kind, visible, dist, dy, told, now, last }){
  if(!kind || !(dist <= THREAT_RANGE[kind]) || Math.abs(dy || 0) > 3.5) return 0;
  if(!visible) return now - last.off >= THREAT_GAP_OFF ? 1 : 0;
  if(told || (kind !== 'rush' && kind !== 'heavy')) return 0;
  return now - Math.max(last.on, last.off) >= THREAT_GAP_ON ? THREAT_GAIN_ON : 0;
}
