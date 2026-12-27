/* 村の残響(宵待ちの村のボス)と、その水鏡の分身の作り直した姿(ENEMY-REBUILD-001、GLB は tools/blender/nextgen/village.py の echo / ghost)。
   今までの姿勢(14-dungeon-duskvillage.js poseDuskEchoBody)が決めた軸・位置を読むだけで、時間・当たり・間合いには触れない。
   体 1 つに、別の時間の人影 2 つが重なる。分身は本体の材質をそのまま使う(姿で本体が分からないように) */
import * as THREE from 'three';
import { clamp, makeFigure, readTint, toward } from './foe-figure.js';
import { fadeByHeight, shift } from './village-figure.js';
import { ECHO_BOSS_LOOK, ECHO_BOSS_TIME } from '../core/dusk-enemies.js';

const WAIST = 1.6;   // 今までの組み立ての、上半身の軸の高さ
const GLOW = 0.34, GHOST_GLOW = 0.30;
const wave = (t, w, p = 0) => Math.sin(t * w + p);

/* 段階 3: 胴・袖・裾が透けて中心の灯りが見える。頭と肘から先は濃いまま(頂点の不透明度をもう 1 組持って差し替える) */
function openByBone(node){
  const g = node.geometry;
  if(g.userData.shut) return;
  const c = g.attributes.color, o = c.clone(), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, solid = node.skeleton.bones.map(b => /^(head|neck|eyes|elbow|hand)/.test(b.name));
  for(let i = 0; i < c.count; i++){
    let w = 0;
    for(const k of ['getX', 'getY', 'getZ', 'getW']) if(solid[si[k](i)]) w += sw[k](i);
    o.setW(i, c.getW(i) * (0.34 + 0.66 * clamp(w, 0, 1)));
  }
  g.userData.shut = c; g.userData.open = o;
}

/* owner = 分身の元(ボス)の姿。本体なら null */
export function createEchoFigure(entry, def, en, owner){
  const P = en.parts || en.echoParts, group = en.group, spec = def.foes.echo, gs = def.foes.ghost;
  fadeByHeight(entry.nodes.get('echo'), spec.fade);
  openByBone(entry.nodes.get('echo'));
  fadeByHeight(entry.nodes.get('ghost'), gs.fade);
  const eyes = [], gone = [];
  if(owner){ const old = []; group.traverse(o => { if(o.name === 'foe-figure') old.push(o); }); old.forEach(o => o.parent && o.parent.remove(o)); }   // 複製で付いてきた本体の姿
  P.upper.traverse(o => { if(!o.isMesh || o === en.body) return; if(!owner && o.name === 'echoEye') eyes.push(o); else gone.push(o); });
  P.skirt.traverse(o => { if(o.isMesh) gone.push(o); });
  const B = makeFigure(entry, 'echo', group, spec);
  const ghosts = [P.ghost, P.ghost2].map(g => { const G = makeFigure(entry, 'ghost', g, gs); G.root.position.y = -WAIST; return G; });
  gone.forEach(o => { if(o.parent && o !== P.skirt) o.parent.remove(o); });
  P.skirt.visible = false;   // 裾の軸(向きの遅れ・沈み)は読むので残す
  for(const G of [B, ...ghosts]) G.far.parent.remove(G.far);
  for(const G of ghosts) G.xray.parent.remove(G.xray);
  // 使わない影の形は外す: 重なる人影は影を落とさない。分身も落とさない(本体との見分けの手がかり、core/dusk-enemies BOSS_CLONE_TELL)
  for(const G of owner ? [B, ...ghosts] : ghosts) G.proxy.parent.remove(G.proxy);
  if(owner){
    B.xray.visible = owner.B.xray.visible;   // 壁越しの影も本体と同じ(無いと、壁の裏で本体が分かる)
    B.fig.material = owner.B.fig.material;
    ghosts.forEach((G, i) => { G.fig.material = owner.ghosts[i].fig.material; });
  } else {
    en.body.material.visible = false;   // 被弾の色・溜めの光・段階 3 の透けの書き先なので、絵だけ消して残す
    en.body.castShadow = false;
    if(en.xrayShells){ en.xrayShells.length = 0; en.xrayShells.push(B.xray); }
    B.xray.visible = en.visLevel !== 'hidden';
    const m = B.fig.material;
    m.vertexColors = true; m.transparent = true; m.emissiveMap = m.map;
    const gm = ghosts[0].fig.material;
    ghosts[1].fig.material = gm;
    gm.vertexColors = true; gm.transparent = true; gm.alphaTest = 0.02; gm.opacity = ECHO_BOSS_LOOK.veilOpacity + 0.12; gm.emissiveMap = gm.map;
    gm.emissive.setRGB(1, 1, 1); gm.emissiveIntensity = GHOST_GLOW;
  }
  B.fig.renderOrder = -0.02;   // 人影は体の後に描く(消えかけた所が体の奥行きを塞がない)
  ghosts.forEach(G => { G.fig.renderOrder = -0.01; });
  // 帽子のつばの奥の目。光の色・段階の変わり方は今までの材質のまま
  const r = B.rig.at('head'), src = owner ? owner.eyes : eyes, mine = [];
  src.forEach((o, i) => {
    const e = owner ? new THREE.Mesh(o.geometry, o.material) : o, w = new THREE.Group();
    w.quaternion.copy(r.rest).invert();
    w.position.set((i ? 1 : -1) * 0.058 - r.pos.x, 2.372 - r.pos.y, 0.156 - r.pos.z).applyQuaternion(w.quaternion);
    e.position.set(0, 0, 0); e.scale.setScalar(ECHO_BOSS_LOOK.eyeScale * 0.46); e.castShadow = false;
    e.userData.noOutline = true; e.userData.foeFigure = true;
    w.add(e); r.b.add(w); mine.push(e);
  });
  return { echo: true, B, ghosts, eyes: mine, own: B.own, fig: B.fig, proxy: owner ? null : B.proxy, time: Math.random() * 6, white: 0, tw: 0, bend: 0.3, lean: 0, lag: 0, lagX: 0, vx: 0, vz: 0, px: null, pz: 0, clone: !!owner };
}
export function disposeEchoFigure(F){ for(const G of [F.B, ...F.ghosts]){ G.fig.skeleton.dispose(); G.far.skeleton.dispose(); } }

export function updateEchoFigure(F, en, dt){
  if(!(dt > 0)) return;
  const P = en.parts || en.echoParts, rig = F.B.rig, k = F.B.spec.k, g = en.group;
  const T = (F.time += dt), wind = clamp(en.eKK || 0, 0, 1), slam = clamp(en.eSlam || 0, 0, 1);
  // ---- 進みと、水の裾の遅れ ----
  if(F.px === null){ F.px = g.position.x; F.pz = g.position.z; }
  const dx = g.position.x - F.px, dz = g.position.z - F.pz, far = Math.hypot(dx, dz) > 1.5, c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
  F.px = g.position.x; F.pz = g.position.z;
  F.vx = toward(F.vx, far ? 0 : (dx * c - dz * s) / dt, 8, dt);
  F.vz = toward(F.vz, far ? 0 : (dx * s + dz * c) / dt, 8, dt);
  F.lag = toward(F.lag, clamp(F.vz * 0.05, -0.10, 0.22), 3, dt);
  F.lagX = toward(F.lagX, clamp(-F.vx * 0.05, -0.16, 0.16), 3, dt);
  // ---- 体: 振りかぶりで伸び上がって反り、叩き下ろしで腰から折れて水へ沈む ----
  F.tw = toward(F.tw, wind > 0 ? 0.42 * wind : slam > 0 ? -0.40 * slam : 0.05 * wave(T, 0.6), slam > 0 ? 18 : 7, dt);
  F.lean = toward(F.lean, wind > 0 ? -0.10 * wind : slam > 0 ? 0.34 * slam : 0.10 + clamp(F.vz * 0.03, 0, 0.10), slam > 0 ? 20 : 6, dt);
  const lean = P.upper.rotation.x + F.lean, lift = (P.upper.position.y - (P.upper.userData.baseY || WAIST)) / k;
  shift(rig, 'waist', 0, lift + 0.07 * wind - 0.13 * slam, 0.03 * slam);
  rig.world('root', 0, 0, 0);
  rig.world('waist', lean * 0.7, F.tw * 0.8, 0.02 * wave(T, 0.7), 'YXZ');
  rig.world('spine', lean * 1.2, F.tw * 1.15, 0.03 * wave(T, 0.7, 0.7), 'YXZ');
  const h = P.head.rotation;
  rig.world('head', h.x - lean * 0.6 - 0.04, F.tw * 0.35, h.z, 'YXZ');
  rig.set('eyes');
  // ---- 腕: 今までの振りの軸に、肘の溜めと手首の遅れを足す。鉤の手が先、網の手が後 ----
  F.bend = toward(F.bend, wind > 0 ? 0.35 + 0.75 * wind : slam > 0 ? 0.08 : 0.24, slam > 0 ? 24 : 8, dt);
  for(const [n, d] of [['L', -1], ['R', 1]]){
    const a = P['arm' + n].rotation, f = P['fore' + n].rotation.x;
    rig.set('shoulder' + n, a.x * (d === 1 ? 1 : 0.9) - lean * 0.4, 0, a.z * 0.9 + d * 0.16);
    rig.set('elbow' + n, Math.min(0.25, f + 0.3) - F.bend, 0, 0);   // 待機中に肘が反る不自然さは残す
    F['hand' + n] = toward(F['hand' + n] || 0, d === 1 ? 0.35 * wind - 0.25 * slam : clamp(-a.x * 0.42, -0.3, 1.0), 7, dt);
    rig.set('hand' + n, F['hand' + n], 0, 0.04 * wave(T, 1.1, d));
  }
  // ---- 水の裾: 向きは体に遅れ、寄せては返す ----
  const turn = P.skirt.rotation.y;
  for(const [n, d] of [['L', -1], ['R', 1]]){
    rig.world('clothF' + n, -0.02 + F.lag * 0.6 + 0.030 * wave(T, 0.9, d), turn, F.lagX + 0.026 * wave(T, 0.75, d * 2));
    rig.world('clothB' + n, F.lag + 0.034 * wave(T, 0.8, d + 2), turn, F.lagX + 0.026 * wave(T, 0.7, d));
    const w = 1 + 0.02 * wave(T, 1.3, d);
    rig.at('clothF' + n).b.scale.set(w, P.skirt.scale.y, w); rig.at('clothB' + n).b.scale.set(w, P.skirt.scale.y, w);
  }
  rig.apply();
  F.ghosts.forEach((G, i) => poseGhost(G, i ? P.ghostArms2 : P.ghostArms, i, T, wind, slam));
  if(F.clone) return;   // 分身の材質は本体の物
  const m = F.B.fig.material, b = en.body.material, open = b.opacity < 0.9;
  if(F.open !== open){ const u = F.B.fig.geometry.userData; F.B.fig.geometry.setAttribute('color', open ? u.open : u.shut); F.open = open; }   // 分身も同じ形を使う
  readTint(F, en, m, dt);
  if(m.emissiveIntensity === 0){
    if(en.special){ m.emissive.copy(b.emissive); m.emissiveIntensity = b.emissiveIntensity * 1.4; }
    else { m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = GLOW + clamp(b.emissiveIntensity - ECHO_BOSS_LOOK.bodyEmissive, 0, 0.5) * 0.4; }
  } else if(F.white > 0) m.emissiveIntensity = 3.0;
  else m.emissiveIntensity += GLOW;
}

/* 重なる人影: 位置・向きは今までの軸(P.ghost)に付いていく。誰かを待って振り返る影と、うつむいて手を動かす影 */
function poseGhost(G, arms, i, T, wind, slam){
  const rig = G.rig, L = ECHO_BOSS_TIME.layers[i], a = arms.rotation.x, still = 1 - Math.max(wind, slam), work = i ? still : 0;
  rig.world('waist', work * 0.10, 0, 0.03 * wave(T, 0.5, i * 2));
  rig.world('spine', work * 0.16, i ? 0 : 0.16 * still, 0);
  rig.world('head', L.headPitch * (0.35 + 0.65 * still) + 0.05, L.headYaw * (0.3 + 0.7 * still), i ? 0.05 : -0.10);
  rig.set('eyes');
  rig.set('shoulderL', a + work * 0.10 * wave(T, 1.7), 0, -0.10 + work * 0.14);
  rig.set('shoulderR', a + work * 0.10 * wave(T, 1.7, 2), 0, 0.10 - work * 0.14);
  const e = -0.26 - work * (0.75 + 0.12 * wave(T, 1.7, 1)) - 0.4 * wind;
  rig.set('elbowL', e, 0, 0); rig.set('elbowR', e + work * 0.15, 0, 0);
  rig.set('handL', 0, 0, 0); rig.set('handR', 0, 0, 0);
  rig.apply();
}
