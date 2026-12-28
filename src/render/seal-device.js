/* 封印の装置(MCI-2)。受け皿と火・飛ぶ光・封の主への赤いアーチ・頭上の印。
   決まり(時間・濃さ・皿の選び方)は core/seal-progress.js。点光源は足さない。床には何も描かない
   (敵の攻撃の赤い印と混ぜない)。当たり判定も持たない。
   状態は色だけでなく形と動きでも変わる: 空の皿 = 火が無い / 灯った皿 = 揺れる火 / 満了 = 火が伸びて回る輪 */
import * as THREE from 'three';
import { ORB_SEC, archAlpha, orbPos, pickBowl } from '../core/seal-progress.js';

const SEG = 28, SOUL = 0xbcd2ff, CRIMSON = 0xa01434, ORBS = 6;

export function createSealDevice(spec){
  const group = new THREE.Group(); group.name = 'sealDevice';
  const iron = new THREE.MeshStandardMaterial({ color: 0x4a4852, roughness: 0.6, metalness: 0.4, emissive: 0x15141a });
  const soul = new THREE.MeshBasicMaterial({ color: SOUL, fog: false });
  const haze = new THREE.MeshBasicMaterial({ color: SOUL, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const red = new THREE.MeshBasicMaterial({ color: CRIMSON, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const cup = new THREE.CylinderGeometry(0.2, 0.09, 0.2, 8), bar = new THREE.BoxGeometry(1, 1, 1);
  const flameG = new THREE.LatheGeometry([[0.03, 0], [0.105, 0.09], [0.1, 0.17], [0.055, 0.31], [0.018, 0.43], [0, 0.5]].map(q => new THREE.Vector2(...q)), 8);
  { const y = flameG.attributes.position, c = []; for(let i = 0; i < y.count; i++){ const k = y.getY(i) / 0.5, w = Math.max(0, 1 - Math.abs(k - 0.3) / 0.5); c.push(0.22 + 0.6 * w, 0.36 + 0.55 * w, 0.95); } flameG.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }   // 芯が白く、根元と先は青い
  const fire = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const ringG = new THREE.TorusGeometry(0.3, 0.028, 4, 4), ball = new THREE.IcosahedronGeometry(0.13, 1), hazeG = new THREE.IcosahedronGeometry(0.3, 1);
  const geos = [cup, bar, flameG, ringG, ball, hazeG], mats = [iron, soul, haze, red, fire];
  const [ax, ay, az] = spec.at;
  const spot = spec.bowls.map(b => [ax + b.u * spec.face, ay + b.v, az]);

  const add = (g, m, p) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.castShadow = false; o.userData.noOutline = true; group.add(o); return o; };
  const cups = new THREE.InstancedMesh(cup, iron, spot.length); cups.userData.noOutline = true; cups.frustumCulled = false; group.add(cups);
  const M = new THREE.Matrix4(); spot.forEach((p, i) => { const k = spec.bowls[i].master ? 1.5 : 1; M.makeScale(k, 1, k).setPosition(p[0], p[1] - 0.1, p[2]); cups.setMatrixAt(i, M); });
  const back = add(bar, iron, [ax, ay - 0.24, az - spec.face * 0.12]); back.scale.set(Math.max(...spec.bowls.map(b => Math.abs(b.u))) * 2 + 0.6, 0.07, 0.1);
  const flames = spot.map((p, i) => { const f = add(flameG, fire, p), h = new THREE.Mesh(hazeG, haze); h.position.y = 0.2; f.add(h); f.visible = false; f.userData.k = spec.bowls[i].master ? 1.5 : 1; return f; });
  const ring = add(ringG, soul, [ax, ay + 0.95, az]); ring.visible = false;            // 満了の時だけ出る、回る菱形の輪
  const masterAt = spec.bowls.findIndex(b => b.master);
  let frame = null, mark = null, arch = null, archPos = null, archA = null;
  if(masterAt >= 0){
    frame = add(ringG, red, [spot[masterAt][0], spot[masterAt][1] + 0.18, spot[masterAt][2]]); frame.scale.setScalar(1.7);      // 主の皿の後ろの、赤い菱形
    mark = add(ringG, red, [0, 0, 0]); mark.renderOrder = 5;                                                                   // 主の頭上。皿と同じ菱形
    const g = new THREE.BufferGeometry(); archPos = new Float32Array((SEG + 1) * 6); archA = new Float32Array((SEG + 1) * 8);
    for(let i = 0; i < archA.length; i += 4){ archA[i] = 0.63; archA[i + 1] = 0.08; archA[i + 2] = 0.2; }
    g.setAttribute('position', new THREE.BufferAttribute(archPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(archA, 4));
    const idx = []; for(let i = 0; i < SEG; i++){ const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    geos.push(g); mats.push(m); arch = new THREE.Mesh(g, m); arch.frustumCulled = false; arch.userData.noOutline = true; group.add(arch);
  }
  const orbs = []; for(let i = 0; i < ORBS; i++){ const o = add(ball, soul, [0, 0, 0]); o.add(new THREE.Mesh(hazeG, haze)); o.visible = false; orbs.push({ o, t: -1, from: null, bowl: -1 }); }
  group.traverse(o => { o.userData.noOutline = true; });

  const lit = new Map();      // 皿の番号 → 灯ってからの秒
  let taken = new Set(), clock = 0, doneT = -1;
  return {
    group,
    /* 灯った火の数。HUD もこの数を出すので、食い違わない */
    lit: () => lit.size,
    flying: () => orbs.filter(x => x.t >= 0).length,
    /* 倒した瞬間。from = 敵の胸の位置 */
    send(from, isMaster){
      const bowl = pickBowl(spec.bowls, isMaster, taken); if(bowl < 0) return;
      taken.add(bowl);
      const x = orbs.find(q => q.t < 0); if(!x || !from){ lit.set(bowl, 0); return; }
      x.t = 0; x.from = from; x.bowl = bowl;
    },
    reset(){ lit.clear(); taken = new Set(); doneT = -1; orbs.forEach(x => { x.t = -1; x.o.visible = false; }); },
    /* master = 封の主の頭の位置か null。cam = カメラの位置 */
    update(dt, { inRoom, sinceEnter, fighting, master, cam }){
      clock += dt; let gained = 0;
      for(const x of orbs){
        if(x.t < 0) continue;
        x.t += dt; const k = x.t / ORB_SEC, p = orbPos(x.from, spot[x.bowl], k);
        x.o.visible = k < 1; x.o.position.set(...p); x.o.scale.setScalar(1.15 - 0.4 * Math.min(1, k));
        if(k >= 1){ x.t = -1; lit.set(x.bowl, 0); gained++; }
      }
      const full = lit.size >= spec.bowls.length; if(full) doneT = doneT < 0 ? 0 : doneT + dt;
      group.visible = inRoom || orbs.some(x => x.t >= 0);
      if(!group.visible) return gained;
      flames.forEach((f, i) => {
        f.visible = lit.has(i); if(!f.visible) return;
        const t = lit.get(i) + dt; lit.set(i, t);
        const pop = 1 + Math.max(0, 1 - t / 0.35) * 0.9, w = Math.sin(clock * 7 + i * 2.1) * 0.09, tall = full ? 1.45 : 1;
        f.scale.set(f.userData.k * pop, f.userData.k * pop * tall * (1 + w), f.userData.k * pop); f.rotation.z = w * 0.7;
      });
      ring.visible = full; if(full){ ring.rotation.y = clock * 1.4; ring.scale.setScalar(Math.min(1.5, doneT * 3)); }
      if(arch){
        const a = master ? archAlpha({ inRoom, sinceEnter, fighting }) : 0, here = spot[masterAt];
        arch.visible = a > 0.02; mark.visible = !!master; frame.rotation.z = clock * 0.25;
        frame.visible = !lit.has(masterAt);
        if(master){ mark.position.set(master[0], master[1] + 0.45 + Math.sin(clock * 2.4) * 0.05, master[2]); mark.rotation.y = Math.atan2(cam.x - master[0], cam.z - master[2]); }
        if(arch.visible){
          for(let i = 0; i <= SEG; i++){
            const k = i / SEG, x = here[0] + (master[0] - here[0]) * k, z = here[2] + (master[2] - here[2]) * k;
            const y = here[1] + (master[1] + 0.35 - here[1]) * k + Math.sin(k * Math.PI) * 1.5;
            const w = 0.035 + 0.05 * Math.sin(k * Math.PI), flow = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(k * 26 - clock * 3.2), 2);   // 装置から主へ流れる濃淡
            archPos.set([x, y + w, z, x, y - w, z], i * 6); archA[i * 8 + 3] = archA[i * 8 + 7] = a * flow;
          }
          arch.geometry.attributes.position.needsUpdate = arch.geometry.attributes.color.needsUpdate = true;
        }
      }
      return gained;
    },
    dispose(){ if(group.parent) group.parent.remove(group); geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); cups.dispose(); },
  };
}
