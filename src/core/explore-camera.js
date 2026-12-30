/* 探索 / 戦闘 / 特殊俯瞰の3モードカメラ(CHAPTER1-EXPERIENCE-REBUILD-001)。
   state・three.js・シーンに依存しない純関数だけを置く(tests/unit/ から直接呼ぶ)。

   ■ 3つのモード
     follow   探索: キャラの後方・目線に近い高さから全身を見る三人称追従
     combat   戦闘: 既存の俯瞰戦闘カメラ(core/battle-camera.js の COMBAT_CAMERA。値は変えない)
     overview 特殊俯瞰: 迷路・分岐・移動床・高低差・仕掛けの区画だけで使う、高い見下ろし

   ■ 切り替えは重み2本のスカラー
     followW   0..1  探索の画を「旧来の見下ろし(EXPLORE_CAMERA)」から「追従」へ寄せる量
     overviewW 0..1  探索の画を特殊俯瞰へ寄せる量
   戦闘の寄り(combatCamBlend)はその上に重ねる。enum を持たないのは battle-camera.js と
   同じ理由 ―― 遷移の途中で別のモードへ向かっても、目標値が入れ替わるだけで滑らかに繋がる。

   ■ camYaw は触らない
   移動はカメラ相対なので、向きの自動回転は従来どおり updateInput() だけが行う。ここが扱うのは
   距離・高さ・注視点の高さと、壁に埋まらないための距離の詰めだけ。 */

import {EXPLORE_CAMERA, EXPLORE_LOOK_Y, COMBAT_CAMERA} from './battle-camera.js';

/* 探索の追従カメラ。後方 5.4m・高さ 2.7m(注視点への俯角 約 15°)から、胸の高さ(1.3m)を見る。
   全身が画面の中ほどに収まり、地平線より上(見上げた地形・建物)が画面の上 1/3 に入る。 */
export const FOLLOW_CAMERA = {dist: 5.4, height: 2.7, lookY: 1.3};

/* 見せ場の画(GXR-003-2)。低く引いて、行き先の建物・湖・空を見せる。VISTA_ZONES の中だけ */
export const VISTA_CAMERA = {dist: 8.0, height: 4.2, lookY: 2.4};
/* 特殊俯瞰。戦闘カメラより一段高く、真上寄り(俯角 約 70°)から区画の形を一度に読ませる。
   斜めに引くと手前の木の葉・壁が画面を塞ぐ(森で確かめた)ので、距離は短く高さで見せる */
export const OVERVIEW_CAMERA = {dist: 4.6, height: 13.0, lookY: 0.6};

/* 戦闘の見下ろし(COMBAT_CAMERA)が使う注視点の高さ(13-update-loop.js の
   COMBAT_CAMERA_Y_OFFSET と同じ値) */
export const CLASSIC_LOOK_Y = 0.75;

/* モード切替の長さ(秒)。重みは一定の速さで動かし、使う時に smoothstep で加減速をつける
   (指数追従だと動き出しが一番速く、高さの差が大きい切り替えで「飛んだ」ように見えるため)。
   俯瞰へ入るのは 0.9 秒、追従へ戻るのは 1.1 秒 ―― どちらも瞬間移動に見えない長さ */
export const MODE_IN_TIME = 0.9;
export const MODE_OUT_TIME = 1.1;

/* ユーザーのカメラ高さ設定(CAMHEIGHT_STEPS、±3m)は見下ろし用の幅なので、追従では 1/4 に縮める */
export const FOLLOW_USER_HEIGHT_SCALE = 0.25;

/* 壁との当たり。カメラ球の半径と、詰めたときの最短距離 */
export const CAMERA_RADIUS = 0.35;
/* これより細い柱(木の幹・街灯・杭)ではカメラを詰めない。幹の脇を通るたびに画が寄ると落ち着かない。
   幹は細いので、映り込んでも一瞬で抜ける */
export const CAMERA_THIN = 1.0;
export const CAMERA_MIN_DIST = 0.8;
/* 壁で詰めたぶんだけカメラを上げる(詰めきった時に +2.2m)。壁際でも、壁ではなく頭越しにキャラと先が見える */
export const COLLIDE_RISE = 2.2;
/* 壁で詰めた距離は素早く詰め(埋まらない)、戻すのはゆっくり(ガタつかない) */
export const COLLIDE_IN_RATE = 18;
export const COLLIDE_OUT_RATE = 3.0;

/* 世界ごとの探索モード。
     follow   探索カメラ(第一章の森の洋館・宵待ちの村・幽霊船)
     classic  旧来の見下ろしのまま(酒場・訓練場・闘技場・時計塔 ―― 時計塔は上の階層を描かない作りで、
              低いカメラでは描いていない上階と外壁の外が見えるため。DEC-023)
              道(road2)も見下ろしのまま ―― 遠くのエリアまで見通せて、景色の描画回数の上限(road2.spec.js、
              iPhone 向けの 60)を超える(宿場で 94)。見晴らしの地点の場面カメラ(DEC-026 HD-2)で遠景を見せる
   一覧に無い世界は classic(第一章の外の場所を勝手に変えない) */
export const WORLD_CAMERA_POLICY = Object.freeze({
  mansion: 'follow',
  duskvillage: 'follow',
  ghostship: 'follow',
  road2: 'classic',
  clocktower: 'classic',
  tavern: 'classic',
});

export function worldCameraMode(worldKey, opts){
  const o = opts || {};
  if(o.testArena) return 'classic';
  if(o.followEnabled === false) return 'classic';
  return WORLD_CAMERA_POLICY[worldKey] || 'classic';
}

/* 特殊俯瞰の区画。{world, minX, maxX, minZ, maxZ, why}。why は文書・テスト用の説明。
   「常時俯瞰にしない」ため、区画は空間を理解する必要のある場所だけに絞る */
export const OVERVIEW_ZONES = Object.freeze([
  // 洋館の森: 墓所への分かれ道 ―― 本道と脇道の形を一度読ませる
  {world: 'mansion', minX: -32, maxX: -23, minZ: -14, maxZ: -7, why: 'forest-branch-graves'},
  // 洋館の森: 窪地への分かれ道(館が初めて見える曲がり角 (-55.5,-26.5) より手前で抜ける)
  {world: 'mansion', minX: -109, maxX: -101, minZ: -25, maxZ: -17, why: 'forest-branch-hollow'},
  // 洋館の森: 落ちた橋と崩れた石橋(切れ目の幅と降りる所を見せる)
  {world: 'mansion', minX: -59, maxX: -47, minZ: -15, maxZ: -5, why: 'forest-bridge-height'},
  {world: 'mansion', minX: -85, maxX: -69, minZ: -36, maxZ: -26, why: 'forest-stone-height'},
  // 洋館の森: 崖棚(高低差。段差の上り口と棚の広さを見せる)
  {world: 'mansion', minX: 19, maxX: 29, minZ: -9, maxZ: 1, why: 'forest-ledge-height'},
  // 宵待ちの村: 中央広場(四方に口があり、北の表通りは閂の門で閉ざされている ―― 回り道を読ませる)
  {world: 'duskvillage', minX: -26, maxX: 26, minZ: 332, maxZ: 370, why: 'dusk-plaza-crossroads'},
  // 宵待ちの村: 水門(仕掛け。門・柱・石垣の並びと開いた先を一度に見せる)
  {world: 'duskvillage', minX: -12, maxX: 12, minZ: 438, maxZ: 462, why: 'dusk-sluice-mechanism', mechanism: true},
  // 幽霊船: 食堂(皿を数える ―― 卓の全体が一度に見えないと数えられない)
  {world: 'ghostship', minX: -38, maxX: -20, minZ: 58, maxZ: 74, why: 'ghostship-mess-plates', mechanism: true},
]);

/* 見せ場の区画(GXR-003-2)。道は景色の描画回数の上限 60(tests/road2.spec.js)に収まる高原だけ(原野の丘は 75 で超えた)。広い俯瞰で歩くうちの、景色を見せたい短い区間だけ。minY は塔のように階が重なる場所の床の高さ */
export const VISTA_ZONES = Object.freeze([
  {world: 'mansion', minX: -16, maxX: 14, minZ: -42, maxZ: -27, why: 'manor-front'},
  {world: 'duskvillage', minX: -14, maxX: 14, minZ: 286, maxZ: 311, why: 'dusk-lake'},
  {world: 'ghostship', minX: -38, maxX: -22, minZ: 196, maxZ: 226, why: 'ship-top-deck'},
  {world: 'clocktower', minX: -280, maxX: -244, minZ: 22, maxZ: 58, minY: 30, why: 'tower-belfry'},
  {world: 'road2', minX: 1084, maxX: 1116, minZ: 670, maxZ: 700, why: 'highland-ring'},
]);
export function vistaZoneAt(worldKey, x, y, z){
  const zn = overviewZoneAt(worldKey, x, z, VISTA_ZONES);
  return zn && (zn.minY === undefined || y >= zn.minY) ? zn : null;
}
/* 走る先を多く見せる(GXR-003-2)。進む向きへ、見る点とカメラを一緒にずらす。横は画面が狭いので控えめ */
export const LOOK_AHEAD = 2.2, LOOK_AHEAD_SIDE = 0.55, LOOK_AHEAD_RATE = 1.5;
export function stepLookAhead(cur, vx, vz, yaw, weight, dt){
  const sp = Math.hypot(vx, vz), k = weight * Math.min(1, sp / 4) * LOOK_AHEAD;
  let tx = 0, tz = 0;
  if(k > 0 && sp > 0.3){
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), f = (vx * fx + vz * fz) / sp, s = (vz * fx - vx * fz) / sp * LOOK_AHEAD_SIDE;
    tx = (fx * f - fz * s) * k; tz = (fz * f + fx * s) * k;
  }
  if(dt > 0){ const a = 1 - Math.exp(-LOOK_AHEAD_RATE * dt); cur.x += (tx - cur.x) * a; cur.z += (tz - cur.z) * a; }
  return cur;
}
export function overviewZoneAt(worldKey, x, z, zones){
  const list = zones || OVERVIEW_ZONES;
  for(let i = 0; i < list.length; i++){
    const zn = list[i];
    if(zn.world === worldKey && x >= zn.minX && x <= zn.maxX && z >= zn.minZ && z <= zn.maxZ) return zn;
  }
  return null;
}

export function stepWeight(current, want, dt, inTime = MODE_IN_TIME, outTime = MODE_OUT_TIME){
  const c = Math.max(0, Math.min(1, current || 0));
  if(!(dt > 0)) return c;
  if(want) return Math.min(1, c + dt / inTime);
  return Math.max(0, c - dt / outTime);
}
/* 重み → 実際に混ぜる量(加減速つき) */
export function easeWeight(w){
  const t = Math.max(0, Math.min(1, w || 0));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t){ return a + (b - a) * t; }

/* 3モードを重ねた最終の距離・高さ・注視点の高さ。out を渡すと割り当てずに書く(毎フレーム呼ぶため)。
     combatBlend 0..1(battle-camera.js)、distBonus は戦闘時の追加距離、userHeight はユーザー設定 */
export function cameraRigAt(followW, overviewW, combatBlend, distBonus, userHeight, out, low = FOLLOW_CAMERA, wideDist = EXPLORE_CAMERA.dist){
  const r = out || {dist: 0, height: 0, lookY: 0};
  const fw = Math.max(0, Math.min(1, followW || 0));
  const ow = Math.max(0, Math.min(1, overviewW || 0));
  const cb = Math.max(0, Math.min(1, combatBlend || 0));
  const uh = userHeight || 0;
  // 探索の画: 旧来の見下ろし → 追従(followW)→ 特殊俯瞰(overviewW)
  let dist = mix(wideDist, low.dist, fw);
  let height = mix(EXPLORE_CAMERA.height + uh, low.height + uh * FOLLOW_USER_HEIGHT_SCALE, fw);
  let lookY = mix(EXPLORE_LOOK_Y, low.lookY, fw);
  dist = mix(dist, OVERVIEW_CAMERA.dist, ow);
  height = mix(height, OVERVIEW_CAMERA.height + uh, ow);
  lookY = mix(lookY, OVERVIEW_CAMERA.lookY, ow);
  // 戦闘: 既存の俯瞰戦闘カメラ(値は battle-camera.js のまま)
  const cDist = COMBAT_CAMERA.dist + Math.max(0, distBonus || 0);
  r.dist = mix(dist, cDist, cb);
  r.height = mix(height, COMBAT_CAMERA.height + uh, cb);
  r.lookY = mix(lookY, CLASSIC_LOOK_Y, cb);
  return r;
}

/* 注視点(px,pz)からカメラ(cx,cz)への線分が、壁(軸平行の箱 {minX,maxX,minZ,maxZ})に最初に当たる
   割合 0..1(当たらなければ 1)。箱は radius だけ膨らませて判定する(カメラ球が壁に埋まらない)。
   注視点を内側に含む箱(自分が立っている足場の境界など)は無視する。
   accept(w) を渡すと、それが真の箱だけを数える(透かせる壁だけ / それ以外だけ。CAMERA-VISUAL-REBUILD-001)。
   高さの帯(y0〜y1)を持つ壁は、y がその帯に入る時だけ当たる(02-world-common.js の wallApplies と同じ)。
   noCamera の壁(低い物)と、CAMERA_THIN 以下の細い柱は無視する。割り当てなし */
export function cameraRayFraction(px, pz, cx, cz, walls, radius, y, accept){
  const dx = cx - px, dz = cz - pz;
  const rad = radius == null ? CAMERA_RADIUS : radius;
  let best = 1;
  if(!walls) return best;
  for(let i = 0; i < walls.length; i++){
    const w = walls[i];
    if(!w || w.noCamera) continue;
    if(accept && !accept(w)) continue;
    if(w.y0 !== undefined && y !== undefined && !(y >= w.y0 - 0.5 && y < w.y1)) continue;
    if(w.maxX - w.minX <= CAMERA_THIN && w.maxZ - w.minZ <= CAMERA_THIN) continue;
    const minX = w.minX - rad, maxX = w.maxX + rad, minZ = w.minZ - rad, maxZ = w.maxZ + rad;
    if(px >= minX && px <= maxX && pz >= minZ && pz <= maxZ) continue;
    let t0 = 0, t1 = best;
    if(Math.abs(dx) < 1e-9){ if(px < minX || px > maxX) continue; }
    else {
      let a = (minX - px) / dx, b = (maxX - px) / dx;
      if(a > b){ const s = a; a = b; b = s; }
      if(a > t0) t0 = a; if(b < t1) t1 = b;
      if(t0 > t1) continue;
    }
    if(Math.abs(dz) < 1e-9){ if(pz < minZ || pz > maxZ) continue; }
    else {
      let a = (minZ - pz) / dz, b = (maxZ - pz) / dz;
      if(a > b){ const s = a; a = b; b = s; }
      if(a > t0) t0 = a; if(b < t1) t1 = b;
      if(t0 > t1) continue;
    }
    if(t0 < best) best = t0;
  }
  return best;
}

/* 壁に当たったときの許される水平距離(最短 CAMERA_MIN_DIST)。fraction は cameraRayFraction の値 */
export function collidedDistance(dist, fraction, minDist = CAMERA_MIN_DIST){
  const f = Math.max(0, Math.min(1, fraction));
  return Math.max(Math.min(dist, minDist), dist * f);
}

/* 実際に使う距離の追従(詰めるのは速く、戻すのはゆっくり) */
export function stepCollideDistance(current, allowed, dt){
  if(!(current > 0)) return allowed;
  if(!(dt > 0)) return current;
  const rate = allowed < current ? COLLIDE_IN_RATE : COLLIDE_OUT_RATE;
  return current + (allowed - current) * (1 - Math.exp(-rate * dt));
}

/* 地形より下へカメラが潜らない高さ。groundY は カメラ真下の地面(無ければ null) */
export const CAMERA_GROUND_CLEARANCE = 0.8;
export function liftAboveGround(camY, groundY, clearance = CAMERA_GROUND_CLEARANCE){
  if(groundY === null || groundY === undefined || !isFinite(groundY)) return camY;
  return Math.max(camY, groundY + clearance);
}

/* 詰めた距離 d(本来の距離 full)のときに足す高さ */
export function collideRise(d, full, rise = COLLIDE_RISE){
  if(!(full > 0)) return 0;
  const k = Math.max(0, Math.min(1, 1 - d / full));
  return rise * k;
}

/* 追従カメラの遠くの描画を、霧(FogExp2)で見えなくなる距離で切る。低いカメラは見下ろしより遠くまで視錐台に入り、
   部屋の島を持たない村では描く回数が倍になった(商店街で 252 → 550)。霧の透過は exp(-(density·d)²) なので、
   d = FOG_CULL_K / density で 1.8%(exp(-4))―― 霧の色に溶けて、切った所は見えない。
   見下ろし(followW = 0)では今までどおり CAMERA_FAR_DEFAULT */
export const CAMERA_FAR_DEFAULT = 500;
export const FOG_CULL_K = 2.0;
export const FOG_CULL_MIN = 60;
export function followFarPlane(followW, fogDensity){
  if(!(followW > 0.5) || !(fogDensity > 0)) return CAMERA_FAR_DEFAULT;
  return Math.max(FOG_CULL_MIN, Math.min(CAMERA_FAR_DEFAULT, FOG_CULL_K / fogDensity));
}

/* =========================================================
   CAMERA-VISUAL-REBUILD-001: 壁際で寄りすぎない追従カメラ

   従来は「注視点 → カメラ」の線分が壁に当たると、その手前まで距離を詰めて上げるだけだった(壁際では
   キャラの頭の真上 0.8m まで寄り、周りが見えなかった)。次の順で視界を確保する。
     1. 横へ回り込む(swing): 向き(camYaw)は変えず、描くときだけカメラを左右へ最大 SWING_MAX 回す。
        移動の向きは camYaw のままなので操作は変わらない。開けている側の角度を選ぶ
     2. 透過(see-through)できる世界では、詰める距離に下限(SEE_MIN_DIST)を置き、間に入った壁を
        「カメラと注視点を結ぶ円錐の中だけ」ディザで抜く(render の seeThrough シェーダ)
     3. それでも背後に空間が無い状態が続く(狭い通路・角)なら、従来の見下ろしへ滑らかに切り替える
        (stepCrampState。入るのと戻るのに別の閾値と継続時間 ―― 往復しない)
   ========================================================= */

/* 回り込みの候補角(rad)。0 を最優先し、小さい角から試す。最大 約 24°(移動の向きとの差が気にならない幅) */
export const SWING_MAX = 0.42;
export const SWING_STEPS = Object.freeze([0, 0.21, -0.21, 0.42, -0.42]);
/* 回り込みの追従の速さ(1/秒)。ゆっくり回す(画が揺れない) */
export const SWING_RATE = 2.4;
/* 透過できる世界で、壁があっても詰めない最短の水平距離(キャラの全身と足元の周りが入る距離) */
export const SEE_MIN_DIST = 4.5;
/* 透過できる世界の、壁で詰めたときの持ち上げ(天井より上へ出ない。従来の COLLIDE_RISE の 3 割) */
export const SEE_RISE = 0.7;

/* 角度 a の候補で、線分が壁まで届く割合。cameraRayFraction を角度ごとに呼ぶだけ */
function fractionAt(px, pz, yaw, dist, walls, y, accept){
  return cameraRayFraction(px, pz, px + Math.sin(yaw) * dist, pz + Math.cos(yaw) * dist, walls, undefined, y, accept);
}

/* 回り込む角度を選ぶ。今の角度 current に近く、壁まで届く割合の高い候補を選ぶ。
   返り値 {swing, fraction}: fraction は選んだ角度での割合(0..1)。out を渡すと割り当てない。
   accept を渡すとその箱だけで測る(透かせる屋内では isSolidWall: 透かせない家具・柱を避けて回る) */
export function chooseSwing(px, pz, yaw, dist, walls, y, current, out, accept){
  const r = out || {swing: 0, fraction: 1};
  const cur = current || 0;
  let best = -Infinity, bestA = 0, bestF = 0, f0 = 1;
  for(let i = 0; i < SWING_STEPS.length; i++){
    const a = SWING_STEPS[i];
    const f = fractionAt(px, pz, yaw + a, dist, walls, y, accept);
    if(a === 0) f0 = f;
    /* 届く割合を最優先し、同じくらいなら 0 に近い角・今の角に近い角(揺れない) */
    const score = f - Math.abs(a) * 0.12 - Math.abs(a - cur) * 0.08;
    if(score > best){ best = score; bestA = a; bestF = f; }
  }
  /* 真後ろが十分に届くなら回さない(開けた所で勝手に回らない) */
  if(f0 >= 0.97){ bestA = 0; bestF = f0; }
  r.swing = bestA; r.fraction = bestF;
  return r;
}

export function stepSwing(current, target, dt){
  const c = current || 0;
  if(!(dt > 0)) return c;
  return c + (target - c) * (1 - Math.exp(-SWING_RATE * dt));
}

/* 透かせる壁(see: true の箱 = 洋館の壁と扉)と、それ以外(家具・柱・書棚)。透かせない箱の前では従来どおり寄る */
export const isSeeWall = w => !!w.see;
export const isSolidWall = w => !w.see;
/* 透過できる世界で許す距離。壁の手前で詰めるが、SEE_MIN_DIST より近くへは寄らない(壁は透過で抜く) */
export function seeThroughDistance(dist, fraction){
  return Math.max(Math.min(dist, SEE_MIN_DIST), collidedDistance(dist, fraction));
}

/* キャラの左右の空き(通路の幅)。注視点から向きに直角な左右へ probe m の線を出し、壁までの距離の和 */
export const WIDTH_PROBE = 3.0;
const notLow = w => !w.low && !w.rail;   // 低い手すり(rail。視界を遮らない)は幅として数えない
export function lateralClearance(px, pz, yaw, walls, y, probe = WIDTH_PROBE){
  const l = cameraRayFraction(px, pz, px + Math.cos(yaw) * probe, pz - Math.sin(yaw) * probe, walls, 0, y, notLow);
  const r = cameraRayFraction(px, pz, px - Math.cos(yaw) * probe, pz + Math.sin(yaw) * probe, walls, 0, y, notLow);
  return (l + r) * probe;
}

/* 背面カメラ → 見下ろしの自動切り替え(狭い・背後が無い)。
     clear: 回り込んだ後でも、壁まで届く割合(0..1)
     width: 左右の空き(m)
   入る: clear < CRAMP_ENTER か width < CRAMP_WIDTH が CRAMP_ENTER_TIME 続いた
   戻る: clear > CRAMP_EXIT かつ width > CRAMP_WIDTH_EXIT が CRAMP_EXIT_TIME 続いた
   閾値の差(ヒステリシス)と継続時間で、柱の脇を一瞬通るだけでは切り替わらない。
   s = {cramped, t}。新しいオブジェクトを返さず s を書き換えて返す(毎フレーム呼ぶため) */
export const CRAMP_ENTER = 0.4;
export const CRAMP_EXIT = 0.72;
export const CRAMP_WIDTH = 2.4;
export const CRAMP_WIDTH_EXIT = 3.2;
export const CRAMP_ENTER_TIME = 0.6;
export const CRAMP_EXIT_TIME = 1.2;
export function stepCrampState(s, clear, width, dt){
  const st = s || {cramped: false, t: 0};
  const d = dt > 0 ? dt : 0;
  if(!st.cramped){
    const tight = clear < CRAMP_ENTER || width < CRAMP_WIDTH;
    st.t = tight ? st.t + d : 0;
    if(st.t >= CRAMP_ENTER_TIME){ st.cramped = true; st.t = 0; }
  } else {
    const open = clear > CRAMP_EXIT && width > CRAMP_WIDTH_EXIT;
    st.t = open ? st.t + d : 0;
    if(st.t >= CRAMP_EXIT_TIME){ st.cramped = false; st.t = 0; }
  }
  return st;
}

/* 透過の強さ(0..1)の追従。入るのは速く(0.25 秒)、戻るのはゆっくり(0.5 秒)―― 急に壁が戻って見えない */
export const SEE_IN_TIME = 0.25;
export const SEE_OUT_TIME = 0.5;
export function stepSeeAmount(current, want, dt){
  return stepWeight(current, want, dt, SEE_IN_TIME, SEE_OUT_TIME);
}

/* 室内の天井より下にカメラを留める(天井の板は下からしか見えない片面。上へ出ると消えてしまう) */
export const CEILING_MARGIN = 0.35;
export function clampBelowCeiling(camY, ceilingY, margin = CEILING_MARGIN){
  if(ceilingY === null || ceilingY === undefined || !isFinite(ceilingY)) return camY;
  return Math.min(camY, ceilingY - margin);
}

/* カメラ(cx,cy,cz)が壁の向こうにいる時、カメラから注視点の側の壁の面までの距離(注視点への線に沿った 3D の長さ)。
   透過のシェーダ(render/see-through.js の stNear)がその手前を全部抜く。壁が間に無ければ 0 */
export function seeNearDistance(px, py, pz, cx, cy, cz, walls, y){
  const f = cameraRayFraction(px, pz, cx, cz, walls, undefined, y, isSeeWall);
  if(!(f < 1)) return 0;
  const h = Math.hypot(cx - px, cz - pz);
  if(!(h > 0)) return 0;
  return (1 - f) * Math.hypot(h, cy - py);
}

function wallCountsForCamera(w, y){
  if(!w || w.noCamera) return false;
  if(w.y0 !== undefined && y !== undefined && !(y >= w.y0 - 0.5 && y < w.y1)) return false;
  if(w.maxX - w.minX <= CAMERA_THIN && w.maxZ - w.minZ <= CAMERA_THIN) return false;
  return true;
}

/* 壁の箱の中にカメラを置かない(めり込まない)。向き yaw・距離 d の点が箱(半径 radius で膨らませた)の中なら、
   箱の向こう側へ抜ける(0.9m 以内、かつ maxD 以内)か、手前へ戻す。注視点を含む箱は数えない(足場の境界)。割り当てなし */
export function clearOfWalls(px, pz, yaw, d, walls, y, radius = CAMERA_RADIUS, maxD = Infinity){
  if(!walls || !(d > 0)) return d;
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  for(let iter = 0; iter < 4; iter++){
    const cx = px + sx * d, cz = pz + sz * d;
    let hit = null;
    for(let i = 0; i < walls.length; i++){
      const w = walls[i];
      if(!wallCountsForCamera(w, y)) continue;
      const minX = w.minX - radius, maxX = w.maxX + radius, minZ = w.minZ - radius, maxZ = w.maxZ + radius;
      if(px >= minX && px <= maxX && pz >= minZ && pz <= maxZ) continue;
      if(cx > minX && cx < maxX && cz > minZ && cz < maxZ){ hit = w; break; }
    }
    if(!hit) return d;
    let t0 = -Infinity, t1 = Infinity;
    const minX = hit.minX - radius, maxX = hit.maxX + radius, minZ = hit.minZ - radius, maxZ = hit.maxZ + radius;
    if(Math.abs(sx) > 1e-9){ let a = (minX - px) / sx, b = (maxX - px) / sx; if(a > b){ const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
    if(Math.abs(sz) > 1e-9){ let a = (minZ - pz) / sz, b = (maxZ - pz) / sz; if(a > b){ const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
    const out = t1 + 0.05, back = t0 - 0.05;
    // 抜けた先が許される距離(透かせない箱の手前)を越えるなら、手前へ戻す
    d = (out - d <= 0.9 && out <= maxD) ? out : Math.max(Math.min(d, CAMERA_MIN_DIST), back);
  }
  return d;
}
