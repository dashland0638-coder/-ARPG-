/* HAWKEYE-HAWK-001 鷹の姿と羽ばたき。GLB の節(tools/blender/nextgen/hawkeye.py: hawk_perched / hawk_body / hawk_wing / hawk_tip。+x の翼だけ)
   から組む。GLB の無い姿(今までの鷹の目)では、簡単な形を作る。位置と向きは呼ぶ側が root へ書く */
import * as THREE from 'three';

function simpleParts(){
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.75, side: THREE.DoubleSide }), light = new THREE.MeshStandardMaterial({ color: 0xb9aa90, roughness: 0.8 });
  const tri = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); return g; };
  const body = new THREE.Group(), trunk = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), light), head = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), dark);
  trunk.scale.set(1, 0.9, 2.0); head.position.set(0, 0.02, 0.19);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 4), dark); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.01, 0.25);
  const tail = new THREE.Mesh(tri([[0, 0.01, -0.12], [0.09, 0.01, -0.40], [-0.09, 0.01, -0.40]]), dark);
  body.add(trunk, head, beak, tail);
  const wing = new THREE.Mesh(tri([[0, 0, 0.05], [0.23, 0, 0.06], [0.23, 0, -0.16], [0, 0, 0.05], [0.23, 0, -0.16], [0, 0, -0.18]]), dark);
  const tip = new THREE.Mesh(tri([[0, 0, 0], [0.42, 0, -0.10], [0.24, 0, -0.26], [0, 0, 0], [0.24, 0, -0.26], [0, 0, -0.22]]), dark);
  return { perched: null, body, wing, tip, own: true };
}
/* parts = { perched, body, wing, tip }(無ければ簡単な形)。finish(o) = 輪郭線などを足す所 */
export function createHawk(parts, finish = null){
  const P = parts || simpleParts(), root = new THREE.Group(); root.name = 'hawk';
  const flying = new THREE.Group(), put = (o, to) => { const c = o.clone(); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1); to.add(c); if(finish) finish(c); return c; };
  put(P.body, flying);
  const sides = [1, -1].map(s => {
    const m = new THREE.Group(), w = new THREE.Group(), t = new THREE.Group();
    m.scale.x = s; w.position.set(0.055, 0.026, 0.040); t.position.set(0.230, 0.004, 0.056);
    put(P.wing, w); put(P.tip, t); w.add(t); m.add(w); flying.add(m);
    return { w, t };
  });
  const perched = P.perched ? put(P.perched, root) : null;
  root.add(flying);
  /* fold 0..1 = 急降下でたたむ(くさび形)、close 0..1 = 腕の上でたたみ切る、beat = 羽ばたきの位相、amp = 振り、spread = 滑空の広げ方 */
  function pose({ sit, fold = 0, close = 0, beat = 0, amp = 0 }){
    if(perched) perched.visible = sit; flying.visible = !sit;
    if(sit) return;
    const up = 0.16 + amp * 0.62 * Math.sin(beat), tipUp = 0.05 + amp * 0.70 * Math.sin(beat - 0.95), back = amp * 0.22 * Math.cos(beat);
    for(const { w, t } of sides){
      w.rotation.set(0, back * 0.5 + fold * 0.55 + close * 0.65, (up * (1 - fold) + fold * 0.10) * (1 - close) - close * 0.35, 'YXZ');
      t.rotation.set(0, 0.10 + Math.max(0, back) + fold * 0.90 + close * 0.45, (tipUp * (1 - fold) - fold * 0.06) * (1 - close), 'YXZ');
    }
  }
  function dispose(){
    if(root.parent) root.parent.remove(root);
    if(P.own) root.traverse(o => { if(o.isMesh){ o.geometry.dispose(); o.material.dispose(); } });
  }
  return { root, pose, dispose, canSit: !!perched };
}

/* 印: 敵の頭の上の、鷹の爪の 3 本の跡と輪。加算合成で、いつもカメラを向く */
let _markGeo = null;
export function createHawkMark(color){
  if(!_markGeo){
    const pts = [], claw = (x, h) => {                                          // 先の細い爪跡
      const n = 6; for(let i = 0; i < n; i++){
        const f = k => { const u = k / n; return [x + 0.05 * Math.sin(u * 2.4) - 0.02, h * (0.5 - u), 0.030 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1))]; };
        const a = f(i), b = f(i + 1); pts.push(a[0] - a[2], a[1], 0, b[0] - b[2], b[1], 0, b[0] + b[2], b[1], 0, a[0] - a[2], a[1], 0, b[0] + b[2], b[1], 0, a[0] + a[2], a[1], 0);
      }
    };
    claw(-0.11, 0.30); claw(0, 0.38); claw(0.11, 0.30);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    _markGeo = { claw: g, ring: new THREE.RingGeometry(0.255, 0.285, 28) };
  }
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const root = new THREE.Group(); root.name = 'hawk-mark'; root.add(new THREE.Mesh(_markGeo.claw, mat), new THREE.Mesh(_markGeo.ring, mat));
  root.traverse(o => { o.renderOrder = 6; o.userData.noOutline = true; });
  return { root, mat, dispose(){ if(root.parent) root.parent.remove(root); mat.dispose(); } };
}
