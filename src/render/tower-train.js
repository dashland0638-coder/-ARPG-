/* 時計塔の「欠けた歯車」の装置(MCI-5。決まりは core/tower-train.js)。床に埋めた盤。1 つを、いま居る階へ移して使う。
   状態は形で分かる: 空き = 軸だけ / はまった = 歯車 / 三つそろう = 三つが噛み合って回り続ける。点光源・当たり判定は持たない */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GEAR_DROP_SEC, TRAIN_NAMES, gearDrop, trainMinute } from '../core/tower-train.js';

const R = 0.52, TEETH = 12, PITCH = R * 2.12;
function gearGeo(){
  const s = new THREE.Shape(), n = TEETH * 4;
  for(let i = 0; i <= n; i++){ const a = i / n * Math.PI * 2, r = (i % 4 === 1 || i % 4 === 2) ? R * 1.14 : R * 0.94; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  for(let i = 0; i < 4; i++){ const h = new THREE.Path(), a = i * Math.PI / 2 + Math.PI / 4; h.absarc(Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52, R * 0.2, 0, Math.PI * 2, true); s.holes.push(h); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.07);
}
export function makeTowerTrain(){
  const iron = new THREE.MeshStandardMaterial({ color: 0x4a4852, roughness: 0.55, metalness: 0.5, emissive: 0x18161c });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc89a48, roughness: 0.4, metalness: 0.6, emissive: 0x7a4c12, emissiveIntensity: 0.5 });
  const face = new THREE.MeshStandardMaterial({ color: 0xe6d8b0, roughness: 0.7, emissive: 0x6a5a38, emissiveIntensity: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1a20, roughness: 0.9 });
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);
  const x = TRAIN_NAMES.map((_, i) => (i - 1) * PITCH), W = PITCH * 3 + 0.3;
  const rim = new THREE.TorusGeometry(0.56, 0.07, 6, 24).toNonIndexed().translate(0, 1.36, 0.04);
  const pins = x.map((v) => new THREE.CylinderGeometry(0.13, 0.13, 0.12, 10).toNonIndexed().rotateX(Math.PI / 2).translate(v, 0, 0.06));
  const frame = new THREE.Mesh(mergeGeometries([box(W, 0.12, 0.12, 0, 0.74, 0), box(W, 0.12, 0.12, 0, -0.74, 0), box(0.12, 1.6, 0.12, -W / 2, 0, 0), box(0.12, 1.6, 0.12, W / 2, 0, 0), rim, ...pins]), iron);
  const well = new THREE.Mesh(new THREE.PlaneGeometry(W, 1.48), dark);   // 歯車の入る、暗い溝
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.54, 24), face); dial.position.set(0, 1.36, 0.02);
  const hand = new THREE.Mesh(box(0.08, 0.46, 0.05, 0, 0.19, 0.05), iron); hand.position.set(0, 1.36, 0.02);
  const g = gearGeo(), gears = x.map((v) => { const m = new THREE.Mesh(g, brass); m.position.x = v; m.visible = false; return m; });
  // 床に寝かせる: 中の +Z が上、+Y が奥
  const plate = new THREE.Group(); plate.rotation.x = -Math.PI / 2; plate.add(well, frame, dial, hand, ...gears);
  const group = new THREE.Group(); group.name = 'towerTrain'; group.add(plate); group.visible = false;
  group.traverse((o) => { o.userData.noOutline = true; });
  let spin = 0, speed = 0, minute = trainMinute(0);
  return {
    group, gears,
    place(s){ group.position.set(s.at[0], s.at[1] + 0.13, s.at[2]); group.rotation.y = s.yaw; },
    /* ages: 名前の順の、はまってからの秒(まだなら null) */
    update(dt, ages){
      const n = ages.filter((t) => t != null && t >= GEAR_DROP_SEC).length, all = n === TRAIN_NAMES.length;
      speed += ((all ? 1.1 : n ? 0.35 : 0) - speed) * Math.min(1, dt * 2); spin += speed * dt;
      gears.forEach((m, i) => {
        m.visible = ages[i] != null; if(!m.visible) return;
        m.position.z = 0.03 + gearDrop(ages[i]); m.rotation.z = (i % 2 ? -1 : 1) * spin + (i % 2 ? Math.PI / TEETH : 0);
      });
      minute += (trainMinute(n) - minute) * Math.min(1, dt * 4);
      hand.rotation.z = -minute / 60 * Math.PI * 2;
    },
  };
}
