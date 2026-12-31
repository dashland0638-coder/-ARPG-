/* 光の届かない点光源の計算を飛ばす(PR #216 の fps 低下)。
   three.js は、届く距離(PointLight.distance)の外でも、全ての点光源の反射を全ての画素で計算してから 0 を掛ける。
   村のように点光源が 20 個以上ある場所では、それが塗りの負荷の多くを占める。
   距離の外では元の計算も必ず 0 なので、飛ばしても絵は変わらない。光の数も変わらず、シェーダの作り直しも起きない */
const CALL = /getPointLightInfo\( pointLight, geometry, directLight \);([\s\S]*?)RE_Direct\( directLight, geometry, material, reflectedLight \);/;
const REACH = 'vec3 reachV = pointLight.position - geometry.position;\n' +
  'if ( pointLight.distance <= 0.0 || pointLight.decay <= 0.0 || dot( reachV, reachV ) < pointLight.distance * pointLight.distance ) {';

export function skipFarPointLights(chunk){
  if(chunk.includes('reachV')) return chunk;
  return chunk.replace(CALL, m => `{\n${REACH}\n${m}\n}\n}`);
}
/* 最初の描画の前に 1 回だけ呼ぶ(作り終えたシェーダには効かない) */
export function installLightRange(THREE){
  THREE.ShaderChunk.lights_fragment_begin = skipFarPointLights(THREE.ShaderChunk.lights_fragment_begin);
}
