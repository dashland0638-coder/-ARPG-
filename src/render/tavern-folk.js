/* 酒場の人物の新しい姿(core/tavern-folk.js の GLB)。骨は無く、呼吸・上体の揺れ・首の動き・歩く脚は頂点シェーダーで動かす。
   three だけに依存する(state・シーンの共有変数には触れない) */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { recordCostumeProblem, registerShadowProxy } from './character-glb.js';
import { attachCharacterShading, setCharacterShading, NEXT_SURFACE } from './character-shading.js';

const _sets = new Map();   // url -> { status, meshes, error, ms, promise }
let _shadowMat = null;

export function loadFolkSet(url, people){
  let e = _sets.get(url);
  if(e) return e.promise;
  const t0 = performance.now();
  e = { status: 'loading', meshes: new Map(), error: null, ms: 0, url };
  _sets.set(url, e);
  const fail = (err) => {
    e.status = 'error'; e.error = String(err && err.message || err); e.ms = performance.now() - t0;
    recordCostumeProblem(url, e.error);
    _sets.delete(url);   // 通信の失敗を覚え続けない(次に人物を建てる時に読み直す)
    return e;
  };
  e.promise = import('three/examples/jsm/libs/meshopt_decoder.module.js').then(m => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(m.MeshoptDecoder);
    return loader.loadAsync(url);
  }).then(gltf => {
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if(o.isMesh) e.meshes.set(o.name, o); });
    for(const [who, poses] of Object.entries(people)) for(const p of poses){
      if(!e.meshes.has(`${who}_${p}`) || !e.meshes.has(`${who}_${p}_S`)) throw new Error(`missing ${who}_${p}`);
    }
    e.meshes.forEach(o => {
      const m = o.material;
      if(m.map) m.map.anisotropy = 4;
      m.envMapIntensity = NEXT_SURFACE.envMapIntensity;
      if(m.normalScale) m.normalScale.setScalar(NEXT_SURFACE.normalScale);
    });
    e.status = 'ready'; e.ms = performance.now() - t0;
    return e;
  }).catch(fail);
  return e.promise;
}
export function folkSetState(url){ return _sets.get(url) || null; }

const VERT = `
  float tfUp = smoothstep( tfBody.x, tfBody.y, position.y );
  float tfHead = smoothstep( tfBody.y - 0.03, tfBody.y + 0.07, position.y );
  transformed.z += tfUp * 0.0045 * sin( tfTime.x * 1.55 );
  transformed.y += tfUp * 0.0030 * sin( tfTime.x * 1.55 - 0.5 );
  transformed.x += tfUp * tfUp * 0.0075 * sin( tfTime.x * 0.47 );
  float tfA = tfHead * tfBody.w * ( sin( tfTime.x * 0.31 ) + 0.5 * sin( tfTime.x * 0.83 + 1.3 ) );
  transformed.xz = vec2( transformed.x * cos( tfA ) + ( transformed.z - tfBody.z ) * sin( tfA ), ( transformed.z - tfBody.z ) * cos( tfA ) - transformed.x * sin( tfA ) + tfBody.z );
  if ( tfTime.z > 0.0 ) {
    float tfSide = clamp( position.x / 0.09, -1.0, 1.0 );
    float tfLeg = max( tfBody.x - position.y, 0.0 );
    float tfSw = tfTime.z * sin( tfTime.y ) * tfSide;
    transformed.z += tfLeg * sin( tfSw );
    transformed.y += tfLeg * ( 1.0 - cos( tfSw ) ) + 0.07 * tfLeg * tfTime.z * max( cos( tfTime.y ) * tfSide, 0.0 );
    transformed.z += tfUp * 0.05 * tfTime.z;
  }
`;
/* 頂点の動きを差し込む(純粋関数。差し込めない時は null) */
export function injectFolkVertex(vs){
  if(!vs.includes('#include <begin_vertex>') || !vs.includes('void main()')) return null;
  return vs.replace('void main()', 'uniform vec4 tfBody;\nuniform vec3 tfTime;\nvoid main()').replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT);
}

/* 1 体分。形とテクスチャは共有し、動きの値だけ別に持つ */
export function createFolk(entry, name, { turn = 0.05, phase = 0 } = {}){
  const src = entry.meshes.get(name), far = entry.meshes.get(name + '_S');
  const ud = src.userData, neck = ud.neck || [0, 1.8, 0], hip = ud.hip || 1;
  const u = { tfBody: { value: new THREE.Vector4(hip, neck[1], neck[2], turn) }, tfTime: { value: new THREE.Vector3(phase, 0, 0) } };
  const mat = src.material.clone();
  attachCharacterShading(mat, (x, y, z) => new THREE.Vector3(x, y, z));
  setCharacterShading(mat, 'atlasNext');
  const shade = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    const v = injectFolkVertex(s.vertexShader);   // 質感の差し込みが begin_vertex を残すので、先に足しても順は変わらない
    if(v){ s.vertexShader = v; Object.assign(s.uniforms, u); }
    shade(s, r);
  };
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + ':folk';
  const root = new THREE.Group();
  root.name = 'tavern-folk';
  const mesh = new THREE.Mesh(src.geometry, mat);
  mesh.applyMatrix4(src.matrixWorld);
  mesh.receiveShadow = false; mesh.castShadow = false;
  if(!_shadowMat) _shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const shadow = new THREE.Mesh(far.geometry, _shadowMat);
  shadow.applyMatrix4(far.matrixWorld);
  shadow.castShadow = true; shadow.visible = false;
  shadow.userData.noOutline = true;
  mesh.userData.folkShared = shadow.userData.folkShared = true;   // 形は全員で共有。人物を片づける側が dispose しない
  root.add(mesh, shadow);
  return {
    root,
    castShadow(){ registerShadowProxy(shadow); },   // 毎フレーム、代役の登録を空にした後で呼ぶ(syncCostumes)
    dispose(){ mat.dispose(); },                  // この 1 体だけの物。形とテクスチャは共有
    stride: () => u.tfTime.value.z,
    update(dt, stride){
      const t = u.tfTime.value;
      t.x += dt;
      t.z += ((stride ? stride.amp : 0) - t.z) * Math.min(1, dt * 9);
      if(t.z < 0.004){ t.z = 0; t.y = 0; }
      if(stride) t.y += stride.rate * dt;
    },
  };
}
