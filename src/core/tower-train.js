/* 時計塔の「欠けた歯車」(MCI-5)。three.js・state に依存しない。
   塔を登る三つの機構(長針の橋・歯車の輪・大鐘)を動かすたびに、装置へ歯車が一つはまり、針が七時十三分から先へ進む。
   どれも元から、動かさないと上へ行けない。ここは数えて見せるだけで、通れる条件は変えない。 */
export const TRAIN_ID = 'towerTrain';
export const TRAIN_NAMES = Object.freeze(['hand', 'wheel', 'bell']);
/* 装置を埋める床。その階の機構(クランク・クラッチ・鐘の綱)のすぐ脇。俯瞰の画をふさがず、踏んで通れる。yaw は手前の向き */
export const TRAIN_STATIONS = Object.freeze([
  Object.freeze({ tier: 1, name: 'hand', at: [-271.6, 8, 43.4], yaw: -Math.PI / 2 }),
  Object.freeze({ tier: 2, name: 'wheel', at: [-269.8, 16, 50], yaw: 0 }),
  Object.freeze({ tier: 4, name: 'bell', at: [-254.6, 34, 29.6], yaw: -Math.PI / 2 }),
]);
export const trainStation = (tier) => TRAIN_STATIONS.find((s) => s.tier === tier) || null;
/* 済んだ機構。着いた一番上の階より下の機構は、動かして来たものとして数える(テストモードの途中開始) */
export function trainDone({ hand, wheel, bell, top }){
  const ran = { hand, wheel, bell };
  return TRAIN_STATIONS.filter((s) => ran[s.name] || top > s.tier).map((s) => s.name);
}
export const GEAR_DROP_SEC = 0.45;
/* はまる歯車の高さ(上から落ちて、軸で一度だけ跳ねる)。0 = はまった */
export function gearDrop(t){
  const k = Math.min(1, Math.max(0, t / GEAR_DROP_SEC));
  return k < 0.75 ? 1.6 * (1 - Math.pow(k / 0.75, 2)) : 0.14 * Math.sin((k - 0.75) / 0.25 * Math.PI);
}
/* 針: 七時十三分から、はまった数だけ一分ずつ進む */
export const trainMinute = (n) => 13 + Math.max(0, Math.min(TRAIN_NAMES.length, n));
