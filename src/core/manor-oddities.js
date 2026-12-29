/* 洋館の「見ていない間に、物だけが変わる」(GXR-006-2)。ここは場所の条件だけを持つ。
   画に映っていないことは、呼ぶ側(03-dungeons-mansion-temple.js)が確かめる */

/* 食堂の皿: 割れた後、食堂(x -30..-17 / z -66..-48)から 3m 以上離れたら戻ってよい */
export function plateMayReturn(state, x, z){
  return state === 'broken' && (x > -14 || x < -33 || z < -69 || z > -45);
}

/* 二階の廊下の椅子(x 74.75 / z -67): 書斎の戸口(z -61)を過ぎて、塞がれた扉のほうへ進んだら
   向き直ってよい。戻って書斎へ入る時に、こちらを向いた椅子が見える。二階に居る時だけ */
export function chairMayTurn(turned, x, z){
  return !turned && x > 50 && x < 104 && z > -57 && z < -24;
}
