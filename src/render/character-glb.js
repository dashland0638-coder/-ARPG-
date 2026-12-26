/* CHARACTER-PIPELINE-001: Blender で作ったキャラクターの GLB をゲームのリグへ載せる。

   ■ 方式(.ai/decisions/DEC-055-character-pipeline.md)
     GLB の骨(SF-Humanoid-L1、core/character-rig.js)は、buildPlayer() が組むピボット(Group)と同じ位置に
     置いてある。ここでは各骨を「対応するピボットの、休めの姿勢からの差分」で毎フレーム動かす:

         D  = (root から見たピボットの今の行列) × (休めの位置への平行移動)⁻¹
         骨 = D × (骨の休めの行列)

     ピボットを回しているのは今までのモーションのコード(CLIPS・歩行・足首・視線・処刑・回避 …)そのもので、
     ここは一切それに触れない ―― 旧モデルと新モデルが同じモーション・同じタイミングで動く。
     Blender 側の骨の向き(ロール)はこの式で打ち消されるので、制作側は自由に向きを決めてよい。

   ■ 持つもの
     loadCostumeAsset / costumeAssetState  … URL ごとに 1 回だけ読む(GLTFLoader)。読み込みの時間も記録する
     instantiateCostume                     … SkeletonUtils.clone で 1 体分を複製(テクスチャ・ジオメトリは共有)
     createPivotDriver                      … 上の式で骨を動かす
     makeSkinnedOutline / makeSkinnedXray   … 既存の輪郭線(背面の殻)・壁越しの影と同じ見え方を、骨で曲がる
                                               メッシュにも付ける(three の skinning のチャンクを使う ShaderMaterial)

   three と three/examples だけに依存する(state・シーンの共有変数には触れない)。 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RIG_BONES, RIG_FACE_BONES, RIG_AUX_BONES, checkRigJoints } from '../core/character-rig.js';

const _cache = new Map();   // url -> { status: 'loading'|'ready'|'error', gltf, error, ms, promise }

function nowMs(){
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

/* 読み込みの失敗・取り違えの記録(黙って旧い姿へ戻さない: DESIGN-SOURCE-OF-TRUTH-001)。
   開発用 UI の帯と E2E が読む */
const _problems = [];
export function costumeAssetProblems(){ return _problems.slice(); }
/* log=false: 呼び出し側が自分で console.error を出す時(取り付けの失敗は例外の stack ごと出す) */
export function recordCostumeProblem(url, error, { log = true } = {}){
  _problems.push({ url, error, at: Math.round(nowMs()) });
  if(log) console.error('[costume] ' + url + ': ' + error + ' (showing the legacy body instead)');
}
const report = recordCostumeProblem;

/* 1 回だけ読む。2 回目以降は同じ Promise を返す。expectId: GLB の節の extras.sf_costume がこの値でなければ失敗
   (別の衣装・古い書き出しを取り違えない) */
export function loadCostumeAsset(url, { expectId = null, meshopt = false } = {}){
  let e = _cache.get(url);
  if(e) return e.promise;
  e = { status: 'loading', gltf: null, error: null, ms: 0, promise: null, url, costumeId: null };
  const t0 = nowMs();
  e.promise = new Promise((resolve) => {
    const loader = new GLTFLoader();
    // 頂点を詰めた GLB(tools/blender/nextgen/pack.py)だけ、展開の部品を読む(ほかの GLB・通常プレイでは読まない)
    const ready = meshopt ? import('three/examples/jsm/libs/meshopt_decoder.module.js').then(m => { loader.setMeshoptDecoder(m.MeshoptDecoder); }) : null;
    const fail = (err) => {
      e.ms = nowMs() - t0;
      e.status = 'error';
      e.error = 'failed to load: ' + String(err && err.message || err);
      report(url, e.error);
      resolve(e);
    };
    const load = () => loader.load(url, (gltf) => {
      e.ms = nowMs() - t0;
      const problems = validateCostumeGltf(gltf, expectId);
      e.costumeId = costumeIdOf(gltf);
      if(problems.length){
        e.status = 'error';
        e.error = 'invalid costume asset: ' + problems.join('; ');
        report(url, e.error);
        resolve(e);
        return;
      }
      prepareCostumeGltf(gltf);
      e.gltf = gltf;
      e.status = 'ready';
      resolve(e);
    }, undefined, fail);
    if(ready) ready.then(load, fail); else load();
  });
  _cache.set(url, e);
  return e.promise;
}

export function costumeAssetState(url){
  return _cache.get(url) || null;
}

/* GLB の衣装の名前(Blender の書き出しが節の extras.sf_costume に入れる。three では userData) */
export function costumeIdOf(gltf){
  let id = null;
  gltf.scene.traverse(o => { if(!id && o.userData && o.userData.sf_costume) id = o.userData.sf_costume; });
  return id;
}

/* GLB が SF-Humanoid-L1 の骨を全部持っているか、期待した衣装か(読み込み時の検査) */
export function validateCostumeGltf(gltf, expectId = null){
  const bad = [];
  if(expectId){
    const id = costumeIdOf(gltf);
    if(id !== expectId) bad.push(`costume id ${id || 'none'} (expected ${expectId})`);
  }
  let skinned = null;
  gltf.scene.traverse(o => { if(o.isSkinnedMesh && !skinned) skinned = o; });
  if(!skinned){ bad.push('no skinned mesh'); return bad; }
  const r = checkRigJoints(skinned.skeleton.bones.map(b => b.name));
  if(!r.ok) bad.push(`joints missing ${r.missing.join(',')} extra ${r.extra.join(',')}`);
  return bad;
}

/* 読み込んだ直後に 1 回だけ: 影・色空間・テクスチャの設定 */
function prepareCostumeGltf(gltf){
  gltf.scene.traverse(o => {
    if(!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      if(!m) return;
      ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach(k => {
        if(m[k]){ m[k].anisotropy = 4; }
      });
    });
  });
}

/* 1 体分の複製。material は全インスタンスで共有(描画の状態を増やさない)。
   LOD: body = LOD0(近景・顔確認モード)、lod1 = ゲームのカメラの距離の本体と輪郭線の殻、lod2 = 壁越しの影の粗い形。
   どれを見せるかは setCostumeLod() */
export function instantiateCostume(entry, { weaponNode = null, offhandNode = null, extraNodes = [] } = {}){
  const src = entry.gltf.scene;
  const root = cloneSkinned(src);
  root.name = 'costume:' + (entry.url.split('/').pop() || 'glb');
  root.updateMatrixWorld(true);
  let body = null, lod1 = null, lod2 = null, weapon = null, offhand = null, faceMesh = null;
  root.traverse(o => {
    if(o.isSkinnedMesh){
      if(/_LOD1/.test(o.name)) lod1 = o;
      else if(/_LOD2/.test(o.name)) lod2 = o;
      else if(/_face$/.test(o.name)) faceMesh = o;   // 顔の別メッシュ(CHARACTER-REBUILD-010): どの LOD でも見せる
      else if(!body) body = o;
    }
    if(weaponNode && o.name === weaponNode) weapon = o;
    if(offhandNode && o.name === offhandNode) offhand = o;
  });
  if(lod2) lod2.visible = false;   // 形だけ使う(壁越しの影の殻)
  if(weapon && weapon.parent) weapon.parent.remove(weapon);
  if(offhand && offhand.parent) offhand.parent.remove(offhand);   // 武器は別に扱う(レガシーの武器の枠へ入れる)
  const extra = {};                                                // 体に付かない節(鷹の目の鷹)。外しておき、使う所が置く
  extraNodes.forEach(n => { const o = root.getObjectByName(n); if(o){ extra[n] = o; o.parent.remove(o); } });
  const skeleton = body.skeleton;
  const bones = {};
  skeleton.bones.forEach(b => { bones[b.name] = b; });
  [body, lod1, lod2, faceMesh].forEach(m => { if(m) m.frustumCulled = false; });
  const inst = { root, body, faceMesh, lod1, lod2, weapon, offhand, extra, skeleton, bones, material: body.material, lod: -1 };
  setCostumeLod(inst, lod1 ? 1 : 0);
  return inst;
}

/* 本体の LOD を切り替える(0 = 近景の細かい形 / 1 = ゲームのカメラの距離)。LOD1 が無い資産はいつも 0 */
export function setCostumeLod(inst, level){
  const lv = (level === 1 && inst.lod1) ? 1 : 0;
  if(inst.lod === lv) return lv;
  inst.lod = lv;
  inst.body.visible = lv === 0;
  if(inst.lod1) inst.lod1.visible = lv === 1;
  return lv;
}

/* 画面の高さに対するキャラクターの高さ(0..1)から LOD を選ぶ。行き来しないよう幅を持たせる */
export const COSTUME_LOD0_ENTER = 0.42, COSTUME_LOD0_LEAVE = 0.36;
export function pickCostumeLod(current, screenFrac){
  if(current === 0) return screenFrac < COSTUME_LOD0_LEAVE ? 1 : 0;
  return screenFrac > COSTUME_LOD0_ENTER ? 0 : 1;
}

/* 骨をレガシーのピボットの差分で動かす。pivots: { 骨の名前: Object3D }(RIG_BONES の legacy)。
   rootObj: プレイヤーの Group(GLB の root はその子) */
export function createPivotDriver(inst, pivots, rootObj, motion = null, follow = null){
  // follow(任意): { 揺れる骨: 付いて行く骨 }。GLB の親と違う骨に付ける(魔法使いの袖の袋は上腕ではなく前腕)
  // motion(任意、CHARACTER-REBUILD-NEXT render/motion-next.js): 手首と揺れる骨の回転を返す。無ければ親に付いて動くだけ
  const order = RIG_BONES.concat(RIG_AUX_BONES).filter(b => inst.bones[b.name]);
  // 休めの姿勢(GLB の root 基準 = rootObj 基準)。instantiate 直後の matrixWorld は root 基準
  inst.root.updateMatrixWorld(true);
  const rootInv0 = new THREE.Matrix4().copy(inst.root.matrixWorld).invert();
  const rest = {}, restPosInv = {};
  for(const b of order){
    const bone = inst.bones[b.name];
    const m = new THREE.Matrix4().multiplyMatrices(rootInv0, bone.matrixWorld);
    rest[b.name] = m;
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    restPosInv[b.name] = new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z);
  }
  const D = {}, Wd = {};
  for(const b of order){ D[b.name] = new THREE.Matrix4(); Wd[b.name] = new THREE.Matrix4(); }
  const rootInv = new THREE.Matrix4();
  const tmp = new THREE.Matrix4(), parentInv = new THREE.Matrix4();
  const I = new THREE.Matrix4();
  const restPos = {};
  for(const b of order){ const p = new THREE.Vector3().setFromMatrixPosition(rest[b.name]); restPos[b.name] = [p.x, p.y, p.z]; }
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), aux = new THREE.Matrix4(), unp = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  // 差分 D に「点 p を中心とした回転 q」を足す
  const turnAbout = (M, p, q) => {
    aux.compose(va.set(p[0], p[1], p[2]), q, one).multiply(unp.makeTranslation(-p[0], -p[1], -p[2]));
    M.multiply(aux);
  };
  return {
    order: order.map(b => b.name),
    rest,
    restPos,   // 骨の休めの位置(root 基準): 体の行との照合(core/character-rig.js rigRestMismatch)
    sync(){
      rootObj.updateMatrixWorld(true);
      rootInv.copy(rootObj.matrixWorld).invert();
      if(motion) motion.auxBegin(rootObj.matrixWorld, performance.now());
      for(const b of order){
        const bone = inst.bones[b.name];
        const pv = b.legacy ? pivots[b.name] : null;
        if(pv){
          // D = (root 基準のピボット) × (休めの位置)⁻¹
          D[b.name].multiplyMatrices(rootInv, pv.matrixWorld).multiply(restPosInv[b.name]);
        } else {
          { const at = (follow && follow[b.name]) || b.parent; D[b.name].copy(at && D[at] ? D[at] : I); }
          if(b.name === 'spine' && D.waist){
            // 腹は胸の半分だけ回る(腰から胸へ少しずつひねれる)
            qa.identity().slerp(qb.setFromRotationMatrix(D.waist), 0.5);
            const p = restPos.spine;
            va.set(p[0], p[1], p[2]).applyMatrix4(D.waist);
            D.spine.compose(va, qa, one).multiply(unp.makeTranslation(-p[0], -p[1], -p[2]));
          } else if(motion){
            const t = motion.aux(b.name, restPos[b.name], D[b.name], rootObj.matrixWorld);
            if(t){ if(t.pre) turnAbout(D[b.name], t.pre.p, t.pre.q); turnAbout(D[b.name], t.p, t.q); }
          }
        }
        // 世界の行列 = rootObj × D × 休め
        Wd[b.name].multiplyMatrices(rootObj.matrixWorld, D[b.name]).multiply(rest[b.name]);
        // ローカル = 親の世界⁻¹ × 世界
        const parentWorld = (b.parent && Wd[b.parent]) ? Wd[b.parent] : bone.parent.matrixWorld;
        parentInv.copy(parentWorld).invert();
        tmp.multiplyMatrices(parentInv, Wd[b.name]);
        tmp.decompose(bone.position, bone.quaternion, bone.scale);
      }
    },
  };
}

/* CHARACTER-REBUILD-005 Phase C: 顔の骨を表情の差分で動かす(GLB に顔の骨がある時だけ。無ければ null)。
   顔の骨は頭の骨の子なので、ピボットの駆動(createPivotDriver)は触らず、頭に付いて動く。
   差分 pose = core/character-expression.js facePose(): { 骨: { t:[m], r:[rad, XYZ], s:[倍] } }。
   向きはキャラクターの空間(root 基準、+Y 上、+Z 前)で、骨の休めの位置を中心に掛ける:
     local' = H0⁻¹ · T(p) · R · S · T(−p) · F0     (H0, F0 = 頭・顔の骨の休めの行列(root 基準)、p = 顔の骨の位置)
   unit: 顔の単位 = 左右の上まぶたの骨の間隔(m) */
export function createFaceDriver(inst){
  const names = RIG_FACE_BONES.filter(n => inst.bones[n]);
  const head = inst.bones.head;
  if(!head || names.length === 0) return null;
  inst.root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(inst.root.matrixWorld).invert();
  const H0inv = new THREE.Matrix4().multiplyMatrices(rootInv, head.matrixWorld).invert();
  const F0 = {}, P = {}, local0 = {};
  for(const n of names){
    const b = inst.bones[n];
    F0[n] = new THREE.Matrix4().multiplyMatrices(rootInv, b.matrixWorld);
    P[n] = new THREE.Vector3().setFromMatrixPosition(F0[n]);
    local0[n] = { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() };
  }
  const unit = (P.lidL && P.lidR) ? P.lidL.distanceTo(P.lidR) : 0;
  const m = new THREE.Matrix4(), t = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tv = new THREE.Vector3();
  return {
    names, unit,
    apply(pose){
      for(const n of names){
        const b = inst.bones[n], d = pose && pose[n];
        if(!d){ b.position.copy(local0[n].p); b.quaternion.copy(local0[n].q); b.scale.copy(local0[n].s); continue; }
        const p = P[n];
        q.setFromEuler(e.set(d.r[0], d.r[1], d.r[2], 'XYZ'));
        sc.set(d.s[0], d.s[1], d.s[2]);
        m.compose(tv.set(p.x + d.t[0], p.y + d.t[1], p.z + d.t[2]), q, sc);
        m.multiply(t.makeTranslation(-p.x, -p.y, -p.z)).multiply(F0[n]);
        m.premultiply(H0inv);
        m.decompose(b.position, b.quaternion, b.scale);
      }
    },
  };
}

/* ---------------------------------------------------------------- 輪郭線・壁越しの影(骨で曲がるメッシュ用)
   既存(05-rendering-rig.js の OUTLINE_VS_PUSH / XRAY_VS)と同じ式に、three の skinning のチャンクを足しただけ */
const SKIN_HEAD = [
  '#include <common>',
  '#include <skinning_pars_vertex>',
].join('\n');
const SKIN_BODY = [
  '#include <skinbase_vertex>',
  'vec3 objectNormal = vec3( normal );',
  '#include <skinnormal_vertex>',
  'vec3 transformed = vec3( position );',
  '#include <skinning_vertex>',
].join('\n');

export const SKINNED_OUTLINE_VS = [
  SKIN_HEAD,
  'uniform float uWidth;',
  'uniform float uPush;',
  'void main(){',
  SKIN_BODY,
  '  transformed += normalize( objectNormal ) * uWidth;',
  '  vec4 mv = modelViewMatrix * vec4( transformed, 1.0 );',
  '  mv.xyz += normalize( mv.xyz ) * uPush;',
  '  gl_Position = projectionMatrix * mv;',
  '}',
].join('\n');
const OUTLINE_FS = 'uniform vec3 uColor;\nvoid main(){ gl_FragColor = vec4( uColor, 1.0 ); }';

export const SKINNED_XRAY_VS = [
  SKIN_HEAD,
  'uniform float uShrink;',
  'void main(){',
  SKIN_BODY,
  '  vec4 viewPos = modelViewMatrix * vec4( transformed, 1.0 );',
  '  vec4 clip = projectionMatrix * viewPos;',
  '  float zb = min( viewPos.z + uShrink, -0.1001 );',
  '  float bz = projectionMatrix[2][2] * zb + projectionMatrix[3][2];',
  '  float bw = projectionMatrix[2][3] * zb + projectionMatrix[3][3];',
  '  gl_Position = vec4( clip.xy, bz * clip.w / bw, clip.w );',
  '}',
].join('\n');
const XRAY_FS = 'uniform vec3 uColor;\nuniform float uOpacity;\nvoid main(){ gl_FragColor = vec4( uColor, uOpacity ); }';

let _outlineMat = null, _xrayMat = null;
export function skinnedOutlineMaterial({ width = 0.015, push = 0.03, color = 0x15111c } = {}){
  if(!_outlineMat){
    _outlineMat = new THREE.ShaderMaterial({
      uniforms: { uWidth: { value: width }, uPush: { value: push }, uColor: { value: new THREE.Color(color) } },
      vertexShader: SKINNED_OUTLINE_VS, fragmentShader: OUTLINE_FS, side: THREE.BackSide, fog: false,
    });
  }
  return _outlineMat;
}
export function skinnedXrayMaterial({ shrink = 2.0, color = 0xffe066, opacity = 0.16 } = {}){
  if(!_xrayMat){
    _xrayMat = new THREE.ShaderMaterial({
      uniforms: { uShrink: { value: shrink }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
      vertexShader: SKINNED_XRAY_VS, fragmentShader: XRAY_FS,
      transparent: true, depthTest: true, depthFunc: THREE.GreaterDepth, depthWrite: false, side: THREE.FrontSide, fog: false,
    });
  }
  return _xrayMat;
}

/* 同じ骨格で曲がる殻。geometry は軽い LOD を使う: 輪郭線 = LOD1、壁越しの影 = LOD2(殻は輪郭だけなので細部は要らない) */
function skinnedShell(src, skeleton, material){
  const shell = new THREE.SkinnedMesh(src.geometry, material);
  shell.bind(skeleton, src.bindMatrix);
  shell.bindMode = src.bindMode;
  shell.frustumCulled = false;
  shell.castShadow = false;
  shell.receiveShadow = false;
  return shell;
}
export function makeSkinnedOutline(src, skeleton, opts){
  const s = skinnedShell(src, skeleton, skinnedOutlineMaterial(opts));
  s.userData.isOutline = true;
  s.userData.outlineKind = 'dark';
  s.userData.outlineAlways = true;
  s.name = 'costume-outline';
  return s;
}
export function makeSkinnedXray(src, skeleton, opts){
  const s = skinnedShell(src, skeleton, skinnedXrayMaterial(opts));
  s.userData.isXray = true; s.renderOrder = -0.03;   // 透ける敵の影(-0.02 / -0.01)より先
  s.name = 'costume-xray';
  return s;
}

/* 影だけを落とす代役(LOD2 の粗い形)。本体の LOD は影を落とさない(castShadow=false)にし、影の描画の三角形を
   LOD1 の約 1/4 にする。ふだんは visible=false で、影の描画の間だけ見せる(withShadowProxies)。
   万一通常の描画に入っても色・深度を書かない */
let _shadowProxyMat = null;
export function makeSkinnedShadowProxy(src, skeleton){
  if(!_shadowProxyMat) _shadowProxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const s = new THREE.SkinnedMesh(src.geometry, _shadowProxyMat);
  s.bind(skeleton, src.bindMatrix);
  s.bindMode = src.bindMode;
  s.frustumCulled = false;
  s.castShadow = true;
  s.receiveShadow = false;
  s.visible = false;
  s.userData.noOutline = true;
  s.userData.shadowProxy = true;
  s.name = 'costume-shadow';
  return s;
}

/* 影の描画(renderer.shadowMap.render)の間だけ代役を見せる。renderer ごとに 1 回だけ包む。
   代役は毎フレームの同期(register)で登録し、影の描画のたびに登録を空にする(捨てた姿を持ち続けない) */
const _shadowProxies = new Set();
export function registerShadowProxy(proxy){ if(proxy) _shadowProxies.add(proxy); }
export function clearShadowProxies(){ _shadowProxies.clear(); }
export function withShadowProxies(renderer){
  const sm = renderer && renderer.shadowMap;
  if(!sm || sm.__costumeProxies) return;
  const orig = sm.render;
  sm.render = function(){
    _shadowProxies.forEach(p => { p.visible = true; });
    try{ return orig.apply(this, arguments); }
    finally{ _shadowProxies.forEach(p => { p.visible = false; }); _shadowProxies.clear(); }
  };
  sm.__costumeProxies = true;
}

/* 計測用: GLB の描画の量(三角形・メッシュ・Material・テクスチャ) */
export function costumeStats(entry){
  if(!entry || !entry.gltf) return null;
  let meshes = 0, tris = 0, lod1Tris = 0, lod2Tris = 0;
  const mats = new Set(), tex = new Set();
  entry.gltf.scene.traverse(o => {
    if(!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    const t = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    if(/_LOD1/.test(o.name)) lod1Tris += t;
    else if(/_LOD2/.test(o.name)) lod2Tris += t;
    else tris += t;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      mats.add(m);
      ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach(k => { if(m[k]) tex.add(m[k]); });
    });
  });
  let texBytes = 0;
  tex.forEach(t => { const im = t.image; if(im && im.width) texBytes += im.width * im.height * 4 * 4 / 3; });
  return { meshes, tris: Math.round(tris), lod1Tris: Math.round(lod1Tris), lod2Tris: Math.round(lod2Tris), materials: mats.size, textures: tex.size, gpuTextureBytes: Math.round(texBytes), loadMs: Math.round(entry.ms) };
}
