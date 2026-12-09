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

import {EXPLORE_CAMERA, COMBAT_CAMERA} from './battle-camera.js';

/* 探索の追従カメラ。後方 5.4m・高さ 2.7m(注視点への俯角 約 15°)から、胸の高さ(1.3m)を見る。
   全身が画面の中ほどに収まり、地平線より上(見上げた地形・建物)が画面の上 1/3 に入る。 */
export const FOLLOW_CAMERA = {dist: 5.4, height: 2.7, lookY: 1.3};

/* 特殊俯瞰。戦闘カメラより一段高く、真上寄り(俯角 約 70°)から区画の形を一度に読ませる。
   斜めに引くと手前の木の葉・壁が画面を塞ぐ(森で確かめた)ので、距離は短く高さで見せる */
export const OVERVIEW_CAMERA = {dist: 4.6, height: 13.0, lookY: 0.6};

/* 旧来の見下ろし(EXPLORE_CAMERA / COMBAT_CAMERA)が使う注視点の高さ(13-update-loop.js の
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
  {world: 'mansion', minX: -62, maxX: -52, minZ: -21.5, maxZ: -15, why: 'forest-branch-hollow'},
  // 洋館の森: 崖棚(高低差。段差の上り口と棚の広さを見せる)
  {world: 'mansion', minX: 19, maxX: 29, minZ: -9, maxZ: 1, why: 'forest-ledge-height'},
  // 宵待ちの村: 中央広場(四方に口があり、北の表通りは閂の門で閉ざされている ―― 回り道を読ませる)
  {world: 'duskvillage', minX: -26, maxX: 26, minZ: 332, maxZ: 370, why: 'dusk-plaza-crossroads'},
  // 宵待ちの村: 水門(仕掛け。門・柱・石垣の並びと開いた先を一度に見せる)
  {world: 'duskvillage', minX: -12, maxX: 12, minZ: 438, maxZ: 462, why: 'dusk-sluice-mechanism'},
  // 幽霊船: 食堂(皿を数える ―― 卓の全体が一度に見えないと数えられない)
  {world: 'ghostship', minX: -38, maxX: -20, minZ: 58, maxZ: 74, why: 'ghostship-mess-plates'},
]);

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
export function cameraRigAt(followW, overviewW, combatBlend, distBonus, userHeight, out){
  const r = out || {dist: 0, height: 0, lookY: 0};
  const fw = Math.max(0, Math.min(1, followW || 0));
  const ow = Math.max(0, Math.min(1, overviewW || 0));
  const cb = Math.max(0, Math.min(1, combatBlend || 0));
  const uh = userHeight || 0;
  // 探索の画: 旧来の見下ろし → 追従(followW)→ 特殊俯瞰(overviewW)
  let dist = mix(EXPLORE_CAMERA.dist, FOLLOW_CAMERA.dist, fw);
  let height = mix(EXPLORE_CAMERA.height + uh, FOLLOW_CAMERA.height + uh * FOLLOW_USER_HEIGHT_SCALE, fw);
  let lookY = mix(CLASSIC_LOOK_Y, FOLLOW_CAMERA.lookY, fw);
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
   高さの帯(y0〜y1)を持つ壁は、y がその帯に入る時だけ当たる(02-world-common.js の wallApplies と同じ)。
   noCamera の壁(低い物)と、CAMERA_THIN 以下の細い柱は無視する。割り当てなし */
export function cameraRayFraction(px, pz, cx, cz, walls, radius, y){
  const dx = cx - px, dz = cz - pz;
  const rad = radius == null ? CAMERA_RADIUS : radius;
  let best = 1;
  if(!walls) return best;
  for(let i = 0; i < walls.length; i++){
    const w = walls[i];
    if(!w || w.noCamera) continue;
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
