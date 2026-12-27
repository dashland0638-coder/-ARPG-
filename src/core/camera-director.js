/* カメラの司令塔(GXR-003-1)。
   「今どの画を見せるか」を優先順の表 1 つで決め、選ばれた画(位置・見る点・追い付く速さ)をカメラへ当てる。
   state・three.js・シーンに依存しない(tests/unit/ から直接呼ぶ)。

   ■ 画の候補(優先順)
     bossTalk   ボスとの会話の寄り
     shipShot   幽霊船の場面カメラ(gsCamShot)
     sceneShot  共通の場面カメラ(sceneCamShot、勝利の顔の寄り)
     lockOn     ボス戦(ボスを画面の奥に置く)
     field      探索・通常戦闘
   状況を足す時は、この順の中に候補を 1 つ足す。updateCamera の中に分岐を足さない。

   ■ 候補は「上から順に、出番かどうかを聞く」
   場面カメラは聞かれた時に自分の時間を進め、終わっていれば降りる。上の候補が出ている間、下の候補は
   聞かれない(時間が進まない)。2 つの場面カメラが同時に減ることは無い。

   ■ ここが決めないもの
   距離・高さ・壁との当たり(core/battle-camera.js、core/explore-camera.js)、向き(state.camYaw)、揺れの大きさ。 */

export const CAMERA_ORDER = ['bossTalk', 'shipShot', 'sceneShot', 'lockOn', 'field'];

/* 1 秒後に残るずれの割合(小さいほど速く追い付く) */
export const POSE_DECAY = {bossTalk: 0.00002, shot: 0.004, play: 0.001};
/* 場面カメラは、コマ落ちの時も 1 コマに 0.1 秒ぶんまでしか進めない(画が飛んで見えないように) */
export const SHOT_MAX_DT = 0.1;
/* ボス戦で、見る点をプレイヤーからボスへ寄せる割合 */
export const LOCK_ON_LOOK = 0.3;

export function decayAlpha(decay, dt){ return 1 - Math.pow(decay, dt); }

/* 使い回す入れ物(毎コマ作らない)。follow: 0..1 このコマで位置をどれだけ寄せるか。shake: 揺れを足すか */
export function makePose(){
  return {key: '', x: 0, y: 0, z: 0, lookX: 0, lookY: 0, lookZ: 0, follow: 1, shake: true};
}

/* 優先順に聞いて、最初に画を出した候補を選ぶ。sources[key](pose, dt) は出番なら true を返して pose を埋める。
   順に無い候補は書き間違いなので、黙って飛ばさずに知らせる */
export function directCamera(sources, pose, dt, order = CAMERA_ORDER){
  for(let i=0;i<order.length;i++){
    const key = order[i], ask = sources[key];
    if(!ask) throw new Error('camera source missing: ' + key);
    pose.follow = 1; pose.shake = true;
    if(ask(pose, dt)){ pose.key = key; return pose; }
  }
  return null;
}

/* カメラへ当てる。揺れは向きを決めた後に足す(揺れても主人公が画面の中心から外れない) */
export function applyCameraPose(camera, pose, shake){
  const p = camera.position, k = pose.follow;
  if(k >= 1){ p.x = pose.x; p.y = pose.y; p.z = pose.z; }
  else { p.x += (pose.x - p.x) * k; p.y += (pose.y - p.y) * k; p.z += (pose.z - p.z) * k; }
  camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
  if(pose.shake && shake){ p.x += shake.x; p.y += shake.y; p.z += shake.z; }
}

/* ボスとの会話の寄り */
export function bossTalkPose(out, boss, yaw, dt){
  out.x = boss.x + Math.sin(yaw) * 3.5; out.y = boss.y + 2.2; out.z = boss.z + Math.cos(yaw) * 3.5;
  out.lookX = boss.x; out.lookY = boss.y + 1.6; out.lookZ = boss.z;
  out.follow = decayAlpha(POSE_DECAY.bossTalk, dt); out.shake = false;
  return out;
}

/* 場面カメラ: 見せる物(x, z、床の高さ y)の少し上・手前から見る。look を渡すとそこを見る */
export function shotPose(out, shot, yaw, lookUp, dt){
  const y = shot.y || 0;
  out.x = shot.x + Math.sin(yaw) * shot.dist; out.y = y + shot.height; out.z = shot.z + Math.cos(yaw) * shot.dist;
  const l = shot.look;
  if(l){ out.lookX = l.x; out.lookY = l.y; out.lookZ = l.z; }
  else { out.lookX = shot.x; out.lookY = y + lookUp; out.lookZ = shot.z; }
  out.follow = decayAlpha(POSE_DECAY.shot, Math.min(dt, SHOT_MAX_DT));
  return out;
}

/* 始めの画(fromPos / fromLook)から、pan 秒かけて加減速しながら移す(shotPose の後に呼ぶ) */
export function panPose(out, fromPos, fromLook, t, pan){
  const k = Math.min(1, t / pan), e = k * k * (3 - 2 * k);
  out.x = fromPos.x + (out.x - fromPos.x) * e;
  out.y = fromPos.y + (out.y - fromPos.y) * e;
  out.z = fromPos.z + (out.z - fromPos.z) * e;
  out.lookX = fromLook.x + (out.lookX - fromLook.x) * e;
  out.lookY = fromLook.y + (out.lookY - fromLook.y) * e;
  out.lookZ = fromLook.z + (out.lookZ - fromLook.z) * e;
  out.follow = 1;
  return out;
}

/* 遊んでいる間の画(ボス戦・探索・戦闘)。desired はカメラの置き場所、look は見る点(足元)、lookY はその高さ */
export function playPose(out, desired, lookX, lookFootY, lookZ, lookY, dt){
  out.x = desired.x; out.y = desired.y; out.z = desired.z;
  out.lookX = lookX; out.lookY = lookFootY + lookY; out.lookZ = lookZ;
  out.follow = decayAlpha(POSE_DECAY.play, dt);
  return out;
}
