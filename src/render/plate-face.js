/* CHARACTER-REBUILD-006: 板の顔の表情(本番の剣士 A・ハイブリッド C)。core/plate-expression.js の表を当てる。

   createPlateFace({ head, eyes, mouth, makePlate })
     head  : 頭のメッシュ(口の形を、その横位置・高さの顔の面へ沿わせる: 今の geometry を光線で測る)
     eyes  : [{ sclera, pupil, highlight }](左 → 右。eyePivot の子。位置は白目の中心からの差で動かす)
     mouth : 元の口の板(頭の子)。形を替える時は geometry だけ差し替え、元の geometry は残す(neutral で戻す)
   返り値: { set(expr) → bool, cur, dispose() }。表情は即座に切り替える(板の顔は 2D の差分と同じく段階で替える) */
import * as THREE from 'three';
import { PLATE_EXPRESSIONS, MOUTH_SHAPES, CLOSED_EYE_SHAPES, plateEyeTransform, plateBrowOutline } from '../core/plate-expression.js';

const _ray = new THREE.Raycaster();
const _o = new THREE.Vector3(), _d = new THREE.Vector3(0, 0, -1);

function surfaceZ(probe, x, y){
  _o.set(x, y, 2);
  _ray.set(_o, _d);
  const hit = _ray.intersectObject(probe, false)[0];
  return hit ? hit.point.z : null;
}

export function createPlateFace({ head, eyes, mouth, makePlate }){
  if(!head || !mouth || !eyes || eyes.length !== 2 || !makePlate) return null;
  const base = eyes.map(e => {
    const s = e.sclera, box = new THREE.Box3().setFromBufferAttribute(s.geometry.getAttribute('position'));
    const size = box.getSize(new THREE.Vector3());
    return {
      e, w: size.x * s.scale.x, h: size.y * s.scale.y, front: box.max.z * s.scale.z, c: s.position.clone(),
      parts: [e.sclera, e.pupil, e.highlight].map(m => ({ m, p: m.position.clone(), s: m.scale.clone(), r: m.rotation.z, vis: m.visible })),
    };
  });
  const mouthBase = { geo: mouth.geometry, mat: mouth.material };
  const mbox = new THREE.Box3().setFromBufferAttribute(mouthBase.geo.getAttribute('position'));
  const mouthHalf = (mbox.max.x - mbox.min.x) / 2;
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x2b1d17 });
  const openMat = new THREE.MeshBasicMaterial({ color: 0x5c2420 });
  const cache = new Map();
  const closedMeshes = [];
  let cur = 'neutral';

  // 口の形: 元の口と同じ中心(mouth.position)、頂点を顔の面へ沿わせる(元の口と同じ 2 mm 手前)
  function mouthGeometry(name, k = 1){
    const key = 'm:' + name + ':' + k;
    if(cache.has(key)) return cache.get(key);
    const pts = MOUTH_SHAPES[name]().map(p => ({ x: p.x * mouthHalf * k, y: p.y * mouthHalf * k }));
    const geo = makePlate(pts, { thickness: 0.004 });
    const probe = new THREE.Mesh(head.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const z0 = surfaceZ(probe, mouth.position.x, mouth.position.y);
    const pa = geo.getAttribute('position');
    for(let i = 0; i < pa.count; i++){
      const z = surfaceZ(probe, pa.getX(i) + mouth.position.x, pa.getY(i) + mouth.position.y);
      if(z != null && z0 != null) pa.setZ(i, pa.getZ(i) + (z - z0) + (z0 + 0.002 - mouth.position.z));
    }
    pa.needsUpdate = true;
    geo.computeVertexNormals();
    probe.material.dispose();
    cache.set(key, geo);
    return geo;
  }

  // 眉: 頭の子。白目の中心を頭の座標へ移し、輪郭の頂点を顔の面の 3 mm 手前へ沿わせる(45° でも浮かない)
  const browMeshes = [];
  function browMesh(i, expr, spec){
    const key = 'b:' + i + ':' + expr;
    if(cache.has(key)) return cache.get(key);
    const b = base[i], side = b.c.x < 0 ? -1 : 1;
    head.updateMatrixWorld(true);
    const c = head.worldToLocal(b.e.sclera.parent.localToWorld(b.c.clone()));
    const pts = plateBrowOutline(spec, side, b.w, b.h).map(p => ({ x: c.x + p.x, y: c.y + p.y }));
    const geo = makePlate(pts, { thickness: 0.003 });
    const probe = new THREE.Mesh(head.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const pa = geo.getAttribute('position');
    for(let j = 0; j < pa.count; j++){
      const z = surfaceZ(probe, pa.getX(j), pa.getY(j));
      pa.setZ(j, pa.getZ(j) + (z != null ? z : c.z) + 0.003);
    }
    pa.needsUpdate = true;
    geo.computeVertexNormals();
    probe.material.dispose();
    const m = new THREE.Mesh(geo, lineMat);
    m.userData.noOutline = true;
    m.visible = false;
    head.add(m);
    browMeshes.push(m);
    cache.set(key, m);
    return m;
  }

  function closedMesh(i, kind){
    const key = 'e:' + i + ':' + kind;
    if(cache.has(key)) return cache.get(key);
    const b = base[i], side = b.c.x < 0 ? -1 : 1;
    const half = b.w / 2;
    const pts = CLOSED_EYE_SHAPES[kind]().map(p => ({ x: p.x * half * (kind === 'squeeze' ? -side : 1), y: p.y * half }));
    if(kind === 'squeeze' && side > 0) pts.reverse();   // 鏡に映すと向きが逆になる(輪郭は反時計回り)
    const m = new THREE.Mesh(makePlate(pts, { thickness: 0.004 }), lineMat);
    m.position.copy(b.c);
    m.position.z += b.front + 0.002;   // 白目の前の面の上
    m.userData.noOutline = true;
    m.visible = false;
    b.e.sclera.parent.add(m);
    closedMeshes.push(m);
    cache.set(key, m);
    return m;
  }

  function set(expr){
    const spec = PLATE_EXPRESSIONS[expr];
    if(!spec) return false;
    cur = expr;
    closedMeshes.forEach(m => { m.visible = false; });
    browMeshes.forEach(m => { m.visible = false; });
    if(spec.brow) base.forEach((b, i) => { browMesh(i, expr, spec.brow).visible = true; });
    base.forEach((b, i) => {
      const side = b.c.x < 0 ? -1 : 1;
      const t = plateEyeTransform(spec.eye, side, b.h);
      b.parts.forEach((q, k) => {
        q.m.visible = q.vis && !t.closed;
        const off = q.p.clone().sub(b.c);
        const cos = Math.cos(t.rz), sin = Math.sin(t.rz);
        const ox = off.x * t.sx, oy = off.y * t.sy;
        q.m.position.set(b.c.x + ox * cos - oy * sin, b.c.y + t.dy + ox * sin + oy * cos, q.p.z);
        const ps = k === 0 ? 1 : t.pupil;
        q.m.scale.set(q.s.x * t.sx * ps, q.s.y * t.sy * ps, q.s.z);
        q.m.rotation.z = q.r + t.rz;
      });
      if(t.closed){
        const m = closedMesh(i, t.closed);
        m.visible = true;
        m.rotation.z = t.closed === 'squeeze' ? 0 : t.rz;
      }
    });
    if(spec.mouth === 'base'){ mouth.geometry = mouthBase.geo; mouth.material = mouthBase.mat; }
    else {
      mouth.geometry = mouthGeometry(spec.mouth, spec.mouthScale || 1);
      mouth.material = (spec.mouth === 'frown' || spec.mouth === 'line') ? mouthBase.mat : openMat;
    }
    return true;
  }

  return {
    set, get cur(){ return cur; },
    dispose(){
      set('neutral');
      closedMeshes.concat(browMeshes).forEach(m => { if(m.parent) m.parent.remove(m); m.geometry.dispose(); });
      cache.forEach((v, k) => { if(k.startsWith('m:')) v.dispose(); });
      lineMat.dispose(); openMat.dispose();
    },
  };
}
