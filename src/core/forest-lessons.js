/* 森で操作を 1 つずつ使ってもらう案内(GXR-005-6)。state・three.js に依存しない。
   ・いま要る 1 つだけを出す。使ったら消え、同じ出撃では二度と出ない
   ・セーブしない。一度クリアした後の再訪では出さない(呼び出し側が enabled で決める) */
export const FOREST_LESSONS = Object.freeze([
  { id: 'move',   button: null,             touch: '左のスティックで歩く',               key: 'W A S D で歩く',                    pad: '左スティックで歩く' },
  { id: 'attack', button: 'btn-attack',     touch: '「攻撃」で斬る。押し続けると連撃',   key: '左クリックで斬る。押し続けると連撃', pad: '攻撃ボタンで斬る。押し続けると連撃' },
  { id: 'jump',   button: 'btn-jump',       touch: '走りながら「JUMP」で飛び越える',     key: '走りながら Space で飛び越える',     pad: '走りながらジャンプで飛び越える' },
  { id: 'dodge',  button: 'btn-dodge',      touch: '床の赤い印から「回避」で抜ける',     key: '床の赤い印から Shift で抜ける',     pad: '床の赤い印から回避で抜ける' },
  { id: 'skill',  button: 'btn-charge',     touch: '光るボタンでスキル。大きく崩せる',   key: 'L でスキル。大きく崩せる',          pad: 'スキルボタンで大きく崩せる' },
  { id: 'potion', button: 'loot-potion-btn', touch: '「🧪」で薬草を使う',                key: 'V で薬草を使う',                    pad: '薬草ボタンで回復する' },
].map(l => Object.freeze(l)));

export const MOVE_DONE_M = 4;

export function createLessons(){ return { done: new Set() }; }

/* o = {enabled, walked(m), near:{bridge, stone}, fights:{first, second, third}(その戦闘の敵が残っているか),
        hpK(0〜1), potions, skillReady, used:{attack, jump, dodge, skill, potion}(このフレームに使ったか)}
   戻り値は、いま出す案内(無ければ null) */
export function stepLessons(L, o){
  const used = o.used || {}, near = o.near || {}, f = o.fights || {};
  if(o.walked >= MOVE_DONE_M) L.done.add('move');
  const fighting = !!(f.first || f.second || f.third), atGap = !!(near.bridge || near.stone);
  // 要る場面で使った時だけ「覚えた」とする(何もない所で押しただけでは消さない)
  const counts = { attack: fighting, dodge: fighting, skill: fighting, jump: atGap, potion: true };
  for(const id of Object.keys(counts)) if(used[id] && counts[id]) L.done.add(id);
  if(!o.enabled) return null;
  const want = [
    ['potion', o.hpK < 0.45 && o.potions > 0],
    ['jump', !fighting && atGap],
    ['attack', fighting],
    ['dodge', !!(f.second || f.third)],
    ['skill', !!f.third && !!o.skillReady],
    ['move', true],
  ].find(([id, on]) => on && !L.done.has(id));
  return want ? FOREST_LESSONS.find(l => l.id === want[0]) : null;
}
export function lessonText(lesson, device){ return lesson ? (lesson[device] || lesson.key) : ''; }
