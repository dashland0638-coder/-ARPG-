  /* =========================================================
     GXR-004-8: 弓師・鷹の目の見切り(決まりと値は core/archer-eye.js)
       見切った敵に急所の印を出し、その間の次の一矢を印へ寄せる。印は 1 本で使い切る。
       構え・引き・放つ動きには触らない。セーブには入らない。
  ========================================================= */
  var EYE = { en: null, t: 0, shot: null, mark: null, h: 1.8 };   // var: 先に走る部品から見られる(TDZ を避ける)
  const EYE_COLOR = 0xffd84a;
  function eyeMark(){
    if(EYE.mark) return EYE.mark;
    const root = new THREE.Group(); root.name = 'archer-eye';
    const line = (color, w, order)=>{   // 細い輪と、中心を指す 4 本。濃い縁を下に敷き、明るい床でも読める
      const mat = new THREE.MeshBasicMaterial({color, transparent:true, depthTest:false, depthWrite:false, side:THREE.DoubleSide, fog:false});
      const add = (geo, x, y)=>{ const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); m.renderOrder = order; m.userData.noOutline = true; root.add(m); };
      add(new THREE.RingGeometry(0.30 - w, 0.30 + w, 32), 0, 0);
      const a = new THREE.PlaneGeometry(0.17 + w, w*2), b = new THREE.PlaneGeometry(w*2, 0.17 + w);
      add(a, 0.33, 0); add(a, -0.33, 0); add(b, 0, 0.33); add(b, 0, -0.33);
      add(new THREE.CircleGeometry(0.035 + w, 12), 0, 0);
      return mat;
    };
    const mats = [line(0x3a2400, 0.034, 7), line(EYE_COLOR, 0.016, 8)];
    return EYE.mark = { root, mats };
  }
  function closeArcherEye(){ EYE.en = null; EYE.t = 0; EYE.shot = null; if(EYE.mark && EYE.mark.root.parent) EYE.mark.root.parent.remove(EYE.mark.root); }
  function eyeCanSee(en){ return !!en && !en.dead && !en.dormant && !!en.group.parent && isBossAccessible(en); }
  /* 見切った(07 の tryPerfectDodge から) */
  function openArcherEye(en){
    if(!state.classDef || state.classDef.key !== 'archer' || !eyeCanSee(en)) return;
    EYE.en = en; EYE.t = ARCHER_EYE.sec; EYE.shot = null;
    // 背丈の分かる敵はそれを使う(24-hawk.js の markPrey と同じ測り方)
    const h = en.sizeH ? en.sizeH * en.group.scale.y : en.figure ? 3.6 : new THREE.Box3().setFromObject(en.group).max.y - en.group.position.y;
    EYE.h = Math.max(0.8, Math.min(4.6, h || 1.8));
  }
  /* 矢を放つ所(11 の spawnProjectileSingle から)。印へ寄せた向きに dir を直し、狙う敵を返す */
  function aimArcherEye(dir){
    const en = EYE.en;
    if(!en || EYE.shot || EYE.t <= 0 || !eyeCanSee(en)) return null;
    const p = en.group.position, yaw = eyeAimYaw(Math.atan2(dir.x, dir.z), p.x - state.pos.x, p.z - state.pos.z);
    if(yaw === null || !hasLineOfSight(state.pos, p)) return null;
    dir.set(Math.sin(yaw), 0, Math.cos(yaw));
    return en;
  }
  /* 刺さった(13 の弾の命中から) */
  function hitArcherEye(p, en){
    closeArcherEye();
    sfx('predictiveHit'); hitStop(0.05); addShake(0.05);
    if(combatVfx) combatVfx.pierce(p.mesh.position, p.dir, EYE_COLOR, 1.4);
    emitArenaFeedback('WEAK POINT', `DMG ×${ARCHER_EYE.mul} / STAGGER ×${ARCHER_EYE.stagger}`);
  }
  function updateArcherEye(dt){
    const en = EYE.en; if(!en) return;
    EYE.t -= dt;
    // 放った矢が飛んでいる間は、印を残す(どこへ向かっているかが見える)
    const flying = EYE.shot && projectiles.includes(EYE.shot);
    if(!eyeCanSee(en) || state.classDef.key !== 'archer' || (EYE.shot ? !flying : EYE.t <= 0)){ closeArcherEye(); return; }
    const m = eyeMark(), look = flying ? { scale: 0.85, alpha: 1 } : eyeMarkLook(EYE.t), g = en.group.position;
    if(!m.root.parent) scene.add(m.root);
    const h = EYE.h;
    m.root.position.set(g.x, g.y + Math.min(2.4, h * 0.62), g.z);
    m.root.quaternion.copy(camera.quaternion);
    m.root.scale.setScalar(look.scale * Math.max(1, Math.min(1.8, h / 1.8)));
    m.root.visible = en.group.visible && !en.offFloor;
    m.mats.forEach(q=>{ q.opacity = look.alpha; });
  }
