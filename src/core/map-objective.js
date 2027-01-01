/* マップの進行条件の台帳(MCI-1、MAP-COMBAT-INTEGRATION-001)。
   「何をいくつ済ませたら、どこが開くか」をここ 1 か所で数える。扉・装置・HUD は progress() だけを読む。
   state・three.js に依存しない。
   ・数えるのは固定の名前。同じ名前は何度知らせても 1 つ(二重カウントが起きない)
   ・達成は一方通行(reset するまで戻らない)
   ・対象がまだ決まっていない(begin 前)は「未開始」で、達成とは区別する */

export const OBJECTIVE_KINDS = ['defeatCount', 'defeatTarget', 'guardians', 'charge', 'switch', 'item', 'boss', 'event'];

/* tag は敵の roomTag。need は倒す数(出る敵の数と合うことを unit で確かめる)。master は「封の主」の種類 */
export const MAP_OBJECTIVES = {
  manorHall: { world: 'mansion', kind: 'defeatCount', need: 4 },
  towerTrain: { world: 'clocktower', kind: 'switch', need: 3 },   // 欠けた歯車(core/tower-train.js)
  manorDeep: { world: 'mansion', kind: 'guardians', need: 4, master: 'butler' },
};

export function createObjectiveLedger(table = MAP_OBJECTIVES){
  const live = new Map();
  let listener = null;
  const known = id => Object.prototype.hasOwnProperty.call(table, id);
  const progress = id => {
    const need = known(id) ? table[id].need : 0, s = live.get(id);
    if(!s) return { id, started: false, done: 0, need, complete: false };
    return { id, started: true, done: Math.min(s.done.size, need), need, complete: s.complete };
  };
  return {
    known, progress,
    ids: () => [...live.keys()],
    /* names: この出撃で数える物の名前 */
    begin(id, names){
      if(!known(id) || !names.length) return false;
      live.set(id, { names: new Set(names), done: new Set(), complete: false });
      return true;
    },
    /* 新しく数えた時だけ true */
    mark(id, name){
      const s = live.get(id);
      if(!s || !s.names.has(name) || s.done.has(name)) return false;
      s.done.add(name);
      const finished = !s.complete && s.done.size >= table[id].need;
      if(finished) s.complete = true;
      if(listener) listener({ ...progress(id), name, finished });
      return true;
    },
    isMarked: (id, name) => !!live.get(id) && live.get(id).done.has(name),
    /* 倒れてやり直す時。対象の名前は残し、数だけ戻す */
    reset(){ live.forEach(s => { s.done.clear(); s.complete = false; }); },
    clear(){ live.clear(); },
    onProgress(fn){ listener = fn; },
  };
}

/* 毎フレームの照合。list は {id, name, foe, retried}。
   ・倒れている敵を数える(どの倒し方でも、知らせの漏れが無い)
   ・倒されずに一覧から消えた・位置が壊れた敵は restore で 1 度だけ持ち場へ戻す。
     2 度目は数えて先へ進める(進めなくなるより良い) */
export function syncObjectiveFoes(ledger, list, { present, restore, giveUp }){
  for(const t of list){
    if(ledger.isMarked(t.id, t.name)) continue;
    if(t.foe.dead){ ledger.mark(t.id, t.name); continue; }
    if(present(t.foe)) continue;
    if(!t.retried){ t.retried = true; restore(t.foe); }
    else { if(giveUp) giveUp(t); ledger.mark(t.id, t.name); }
  }
}
