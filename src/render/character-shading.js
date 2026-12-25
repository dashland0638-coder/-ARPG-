/* VISUAL-REBUILD-001 VR-1(Material Foundation): キャラクターの素材の見え方を、MeshStandardMaterial の
   シェーダーの最後に小さな項を足して整える。新しい Material の種類は作らない(onBeforeCompile で
   標準のシェーダーに数行を差し込むだけ。プログラムは全素材で 1 つを共有: customProgramCacheKey)。

   足す項(すべて uniform。値 0 なら元の MeshStandardMaterial と同じ結果):
   ・hueKeep  : 光の色に染まりすぎた色を、素材の色相へ引き戻す(明るさは光のまま)。
                夕方の赤茶色・夜の灰色を防ぐ(肌で強く、布は弱く)
   ・lift     : 素材の色そのものを少しだけ足す(暗所で顔・形が潰れない下限。光源の色を使わない)
   ・sss      : 明暗の境目(中間の明るさ)に暖かい色を足す(肌の柔らかさ。擬似的な表面下散乱)
   ・sheen    : 視線に対して斜めの面の縁に柔らかい光(布の毛羽・毛皮・髪の光沢)
   ・envTint  : 映り込み(envMap)を半球光の空の色で染め、明るさも合わせる(金属が夜に光らない)
   ・band     : 髪の上面の柔らかい光沢の帯(エンジェルリング。CHARACTER-REBUILD-001 W5)。面の向きがワールドの上から
                斜め上(法線の上向きの成分 bandLo〜bandHi)の所に、素材の色に依らない明るさで足す。暗い髪色が
                背面から黒い穴(一色の塊)に見えるのを防ぐ。光の明るさに合わせて弱める(暗所で光らない)
   ・texBias  : 色のテクスチャを 1 段粗い mip から読む(焼き込んだ細かい汚れ・ノイズを、地形・敵の無地に近い
                色の面へならす。形の陰影は法線・光から出るので消えない。CHARACTER-REBUILD-005 世界との質感の統一)
   ・albedo   : 素材の色の [明るさの倍率, 彩度, ガンマ](暗く焼けた色を持ち上げ、地形・敵と同じ明るさの帯へ)。
                [1, 1, 1] で元のまま
   THREE に依存しない(色は [r,g,b] の線形値)。unit テストで差し込みを確かめる */

export const CHARACTER_SHADING_KEY = 'vr1-character-shading';

/* 素材の役割ごとの値。色は線形の [r,g,b]。値は 5 つの光の条件(tools/visual-capture)で決めた */
export const CHARACTER_SHADING = {
  none:    { hueKeep: 0,    lift: 0,     sss: [0, 0, 0],          sheen: [0, 0, 0],          sheenPow: 3,   envTint: 0 },
  skin:    { hueKeep: 0.55, lift: 0.055, sss: [0.42, 0.10, 0.05], sheen: [0.10, 0.075, 0.065], sheenPow: 3.0, envTint: 0 },
  cloth:   { hueKeep: 0.25, lift: 0.018, sss: [0, 0, 0],          sheen: [0.075, 0.08, 0.09], sheenPow: 2.4, envTint: 0 },
  // 帽子: 布と同じ素材。暗い背景で頭の上端が沈まないよう、斜めの面の光(縁)を布より強く・広く(E-1 = A の輪郭の分離)
  hat:     { hueKeep: 0.25, lift: 0.018, sss: [0, 0, 0],          sheen: [0.13, 0.14, 0.16], sheenPow: 1.8, envTint: 0 },
  inner:   { hueKeep: 0.25, lift: 0.014, sss: [0, 0, 0],          sheen: [0.05, 0.055, 0.06], sheenPow: 2.6, envTint: 0 },
  fur:     { hueKeep: 0.30, lift: 0.030, sss: [0.06, 0.04, 0.02], sheen: [0.26, 0.24, 0.21], sheenPow: 1.6, envTint: 0 },
  leather: { hueKeep: 0.20, lift: 0.012, sss: [0, 0, 0],          sheen: [0.03, 0.025, 0.02], sheenPow: 4.0, envTint: 0 },
  metal:   { hueKeep: 0.10, lift: 0.010, sss: [0, 0, 0],          sheen: [0, 0, 0],          sheenPow: 3,   envTint: 2.4 },
  // 敵・ボス(ENEMY-VISUAL-UNIFY-001)。暗い背景でシルエットが沈まないよう、縁の光(sheen)を布より少し強く。
  // 皮・布・肉(foeSoft)と、石・木・骨・甲殻のような粗い素材(foeHard: 縁は細く、下限は控えめ)。
  // 色相の引き戻し(hueKeep)は弱く: 敵は場面の光(夕暮れ・夜)に染まって背景と同じ世界にいる方が読みやすい(撮影で確認)
  foeSoft: { hueKeep: 0.06, lift: 0.020, sss: [0.05, 0.025, 0.015], sheen: [0.13, 0.13, 0.14], sheenPow: 2.0, envTint: 0 },
  foeHard: { hueKeep: 0.05, lift: 0.014, sss: [0, 0, 0],          sheen: [0.09, 0.09, 0.095], sheenPow: 2.6, envTint: 0 },
  // 髪: 縁の光(sheen)を広く強くすると、凸の後頭部の中央だけが暗く残り「穴」に見えた(W5)。縁は細く弱く、
  // 光沢の帯は帽子の下から見える後頭部(法線が水平〜斜め上)にも掛かる範囲にする
  hair:    { hueKeep: 0.20, lift: 0.016, sss: [0, 0, 0],          sheen: [0.12, 0.12, 0.14], sheenPow: 2.2, envTint: 0,
             band: [0.075, 0.070, 0.068], bandLo: -0.30, bandHi: 0.70 },
  // Blender の焼き込み(1 枚のアトラス: 肌・布・革・金属が 1 つの Material、CHARACTER-PIPELINE-001)。
  // 素材の差は焼いた色・粗さ・金属度のテクスチャが持つので、ここは布寄りの弱い共通の値だけ。
  // 金属の映り込みの強さは Material の envMapIntensity で抑える(envTint は金属専用の役割のまま)
  atlas:   { hueKeep: 0.22, lift: 0.016, sss: [0.05, 0.015, 0.008], sheen: [0.06, 0.065, 0.07], sheenPow: 2.6, envTint: 0 },
  // CHARACTER-REBUILD-005: 焼き込みの衣装(設定画準拠の作業用 GLB)を、地形・敵(無地の MeshStandardMaterial、
  // 粗さ 0.8〜0.95)と同じ世界の質感へ。細かい汚れを 2 段の mip でならし、暗い色を持ち上げる
  // Phase A round 2: mip の偏りは 1 段まで。偏りと色の整えは頭(模型の高さ 2.10〜2.18 m から上: 顔の線・眉・睫毛・唇・肌・髪)には掛けない。
  // 粗さはシェーダーで下限を掛ける(GLB の粗さは map だけで factor は 1。Material の roughness では下限にならない)
  atlasWorld: { hueKeep: 0.22, lift: 0.030, sss: [0.05, 0.015, 0.008], sheen: [0.07, 0.075, 0.08], sheenPow: 2.4, envTint: 0,
                texBias: 1.0, biasFade: [2.10, 2.18], albedo: [1.25, 1.0, 0.88], roughMin: 0.82 },
  // CHARACTER-REBUILD-010: 新世代の剣士。素材の差(布 = 粗い、革 = 鈍い艶、金具 = 金属、髪 = 帯の艶)を焼いた粗さ・金属度で
  // 見せるので、粗さの下限は低く。顔の別メッシュ・首・耳(体のアトラス)の境目が出ないよう、同じ役割を両方に使う
  atlasNext: { hueKeep: 0.28, lift: 0.034, sss: [0.09, 0.028, 0.014], sheen: [0.065, 0.065, 0.068], sheenPow: 2.6, envTint: 0, roughMin: 0.34,
               albedo: [1.10, 1.0, 0.82], biasFade: [1e6, 2e6], skinGain: 1.5 },   // 暗い布・革だけを大きく持ち上げる(明るい肌は少し)。高さでは分けない
};

/* 世界に合わせる Material の値(色以外。焼き込みの衣装の材質へ書く): 法線の凹凸を弱め、映り込みを抑える。
   粗さの下限は役割の roughMin(シェーダー側)で掛ける */
export const WORLD_MATCH_SURFACE = { normalScale: 0.45, envMapIntensity: 0.45 };
/* 新世代の剣士(atlasNext)の Material の値 */
export const NEXT_SURFACE = { normalScale: 0.85, envMapIntensity: 0.55 };

const FRAG_HEAD = [
  '#define CS_K 0.40',
  '#define CS_M 0.62',
  'uniform float csHueKeep;',
  'uniform float csLift;',
  'uniform vec3 csSss;',
  'uniform vec3 csSheen;',
  'uniform float csSheenPow;',
  'uniform float csEnvTint;',
  'uniform vec3 csBand;',
  'uniform vec3 csBandRange;',
  'uniform float csTexBias;',
  'uniform vec3 csAlbedo;',
  'uniform float csRoughMin;',
  'uniform vec2 csBiasFade;',
  'uniform vec3 csLining;',
  'uniform float csLiningRed;',
  'uniform float csSkinGain;',
  'float csSkinMask = 0.0;',
  'varying float csObjY;',
].join('\n');

// 頂点: 模型の空間の高さ(骨で動かす前の値)を渡す。頭だけ mip の偏りを外すため
const VERT_HEAD = 'varying float csObjY;';
const VERT_BEGIN = '#include <begin_vertex>\n  csObjY = position.y;';

// 色のテクスチャ: csTexBias の mip の偏りで読み、[倍率, 彩度, ガンマ] で整える(既定 0 / [1,1,1] で元と同じ)
const FRAG_MAP = [
  'float csBody = 1.0 - smoothstep( csBiasFade.x, csBiasFade.y, csObjY );',   // 1 = 体、0 = 頭(顔・髪は焼いたまま)
  '#ifdef USE_MAP',
  '  diffuseColor *= texture2D( map, vMapUv, csTexBias * csBody );',
  '#endif',
  'if ( csAlbedo != vec3( 1.0 ) ) {',   // 既定値では何もしない(mediump の pow でも元と同じ値)
  '  float csL0 = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );',
  '  vec3 csG = max( mix( vec3( csL0 ), diffuseColor.rgb, csAlbedo.y ), 0.0 );',
  '  csG = pow( csG, vec3( csAlbedo.z ) ) * csAlbedo.x;',
  '  diffuseColor.rgb = mix( diffuseColor.rgb, csG, csBody );',
  '}',
  '#ifdef DOUBLE_SIDED',
  'if ( ! gl_FrontFacing && csLining.r >= 0.0 ) {',   // 布の裏(setCharacterLining を呼んだ素材だけ)。白い布の裏だけを塗り、肌・髪・革などの裏は今までどおり描かない
  '  float csMx = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), csMn = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );',
  '  if ( csLiningRed > 0.5 ? ( csMx < 0.10 || csMx > diffuseColor.r || csMx - csMn < 0.55 * csMx || diffuseColor.g > 0.30 * csMx ) : ( csMx < 0.10 || csMx - csMn > 0.36 * csMx ) ) discard;',   // csLiningRed: 赤い布の裏を塗る姿(バーサーカー)
  '  diffuseColor.rgb = csLining;',
  '}',
  '#endif',
].join('\n');

// 間接光の映り込みを、半球光の空の色(色 × 強さ)で染める。半球光が無い場面では弱めるだけ
// 粗さの下限(既定 0 = 元と同じ)
const FRAG_ROUGH = '#include <roughnessmap_fragment>\n  roughnessFactor = max( roughnessFactor, csRoughMin );';

// 肌の色(明るく、暖かく、白くも金色・木の色でもない、金属でない色)だけを明るくする。設定画の「明るい肌と濃い髪」の対比(CHARACTER-REBUILD-NEXT 顔。既定 1 = 元と同じ)
const FRAG_SKIN = [
  '#include <metalnessmap_fragment>',
  'if ( csSkinGain != 1.0 ) {',
  '  float csR = max( diffuseColor.r, 1e-4 ), csGr = diffuseColor.g / csR, csBr = diffuseColor.b / csR;',
  '  float csSk = smoothstep( 0.32, 0.60, csR ) * smoothstep( 0.27, 0.36, csBr ) * ( 1.0 - smoothstep( 0.66, 0.80, csBr ) ) * ( 1.0 - smoothstep( 0.69, 0.76, csGr ) );',
  '  csSkinMask = csSk * ( 1.0 - metalnessFactor );',
  '  diffuseColor.rgb *= mix( 1.0, csSkinGain, csSkinMask );',
  '}',
].join('\n');

const FRAG_ENV = [
  '#include <lights_fragment_end>',
  '#if NUM_HEMI_LIGHTS > 0',
  '  if ( csEnvTint > 0.0 ) reflectedLight.indirectSpecular *= hemisphereLights[ 0 ].skyColor * csEnvTint;',
  '#else',
  '  if ( csEnvTint > 0.0 ) reflectedLight.indirectSpecular *= 0.25;',   // 半球光が無い場面: 中立の灰色で光らないよう弱める
  '#endif',
].join('\n');

const FRAG_TAIL = [
  '{',
  '  const vec3 csW = vec3( 0.2126, 0.7152, 0.0722 );',
  '  float csLum = dot( outgoingLight, csW );',
  '  vec3 csHue = diffuseColor.rgb / max( dot( diffuseColor.rgb, csW ), 1e-4 );',
  '  outgoingLight = mix( outgoingLight, csHue * csLum, max( 0.85 * csSkinMask, csHueKeep ) );',   // 肌は色みを強く保つ(光とトーンの圧縮で白く抜けない)
  '  outgoingLight *= mix( vec3( 1.0 ), vec3( 1.10, 0.95, 0.90 ), csSkinMask );',
  '  float csSkL = dot( outgoingLight, csW );',   // 肌の明るさの上限: 昼の強い光で白く飛ばさない(暗い場面はそのまま)
  '  float csSkT = csSkL <= CS_K ? csSkL : CS_K + ( CS_M - CS_K ) * ( 1.0 - exp( ( CS_K - csSkL ) / ( CS_M - CS_K ) ) );',
  '  outgoingLight *= mix( 1.0, csSkT / max( csSkL, 1e-4 ), csSkinMask );',
  '  float csMid = smoothstep( 0.0, 0.18, csLum ) * ( 1.0 - smoothstep( 0.18, 0.75, csLum ) );',
  '  outgoingLight += csSss * csMid * csLum;',
  '  outgoingLight += diffuseColor.rgb * csLift;',
  '  vec3 csN = normalize( normal );',
  '  vec3 csV = normalize( vViewPosition );',
  '  float csFres = pow( 1.0 - clamp( abs( dot( csN, csV ) ), 0.0, 1.0 ), csSheenPow );',
  '  outgoingLight += csSheen * csFres * ( 0.3 + csLum );',
  '  if ( csBand.r + csBand.g + csBand.b > 0.0 ) {',
  '    vec3 csUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );',
  '    float csNy = dot( csN, csUp );',
  '    float csMidB = 0.5 * ( csBandRange.x + csBandRange.y );',
  '    float csB = smoothstep( csBandRange.x, csMidB, csNy ) * ( 1.0 - smoothstep( csMidB, csBandRange.y, csNy ) );',
  '    outgoingLight += csBand * csB * clamp( 0.25 + csLum * 6.0, 0.0, 1.0 );',
  '  }',
  '}',
].join('\n');

/* fragmentShader の文字列へ項を差し込む(純粋関数。unit テスト用に分けている)。
   three r154 の最後の段は <opaque_fragment>(古い版は <output_fragment>) */
export function injectCharacterShading(fragmentShader){
  let s = fragmentShader;
  const tailAt = s.includes('#include <opaque_fragment>') ? '#include <opaque_fragment>'
    : (s.includes('#include <output_fragment>') ? '#include <output_fragment>' : null);
  if(!tailAt || !s.includes('#include <lights_fragment_end>') || !s.includes('void main()')) return null;
  s = s.replace('void main()', FRAG_HEAD + '\nvoid main()');
  if(s.includes('#include <map_fragment>')) s = s.replace('#include <map_fragment>', FRAG_MAP);
  if(s.includes('#include <roughnessmap_fragment>')) s = s.replace('#include <roughnessmap_fragment>', FRAG_ROUGH);
  if(s.includes('#include <metalnessmap_fragment>')) s = s.replace('#include <metalnessmap_fragment>', FRAG_SKIN);
  s = s.replace('#include <lights_fragment_end>', FRAG_ENV);
  s = s.replace(tailAt, FRAG_TAIL + '\n' + tailAt);
  return s;
}

/* vertexShader へ高さの varying を足す(純粋関数)。差し込めない時は null(その時は fragment も触らない) */
export function injectCharacterVertex(vertexShader){
  if(!vertexShader.includes('#include <begin_vertex>') || !vertexShader.includes('void main()')) return null;
  return vertexShader.replace('void main()', VERT_HEAD + '\nvoid main()').replace('#include <begin_vertex>', VERT_BEGIN);
}

/* Material に差し込みを付ける(1 回だけ)。uniform の入れ物は mat.userData.cs(値は setCharacterShading で) */
export function attachCharacterShading(mat, makeVec3){
  if(!mat || mat.userData.csUniforms) return mat;
  const u = {
    csHueKeep: { value: 0 }, csLift: { value: 0 }, csSss: { value: makeVec3(0, 0, 0) },
    csSheen: { value: makeVec3(0, 0, 0) }, csSheenPow: { value: 3 }, csEnvTint: { value: 0 },
    csBand: { value: makeVec3(0, 0, 0) }, csBandRange: { value: makeVec3(0.3, 0.8, 0) },
    csTexBias: { value: 0 }, csAlbedo: { value: makeVec3(1, 1, 1) },
    csLining: { value: makeVec3(-1, -1, -1) },
    csLiningRed: { value: 0 },
    csSkinGain: { value: 1 },
    csRoughMin: { value: 0 }, csBiasFade: { value: { x: 9000, y: 10000, isVector2: true } },
  };
  Object.defineProperty(mat.userData, 'csUniforms', { value: u, enumerable: false, configurable: true });
  mat.onBeforeCompile = (shader) => {
    const vs = injectCharacterVertex(shader.vertexShader);
    const fs = vs && injectCharacterShading(shader.fragmentShader);
    if(!fs) return;
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
    Object.assign(shader.uniforms, u);
  };
  mat.customProgramCacheKey = () => CHARACTER_SHADING_KEY;
  mat.needsUpdate = true;
  return mat;
}

/* 布の裏側をこの色で描く(両面)。裏地を別の面にすると、曲がった時に表と互いに突き抜けるので、面は 1 枚にする。rgb = 線形の 0..1。red: 白い布ではなく赤い布の裏を塗る */
export function setCharacterLining(mat, rgb, doubleSide, red = false){
  const u = mat && mat.userData && mat.userData.csUniforms;
  if(!u || !rgb) return false;
  u.csLining.value.set(rgb[0], rgb[1], rgb[2]); if(u.csLiningRed) u.csLiningRed.value = red ? 1 : 0; mat.side = doubleSide; mat.needsUpdate = true;
  return true;
}

/* 役割の値を uniform へ書く。差し込みの無い Material には何もしない */
export function setCharacterShading(mat, role){
  const u = mat && mat.userData && mat.userData.csUniforms;
  if(!u) return false;
  const p = CHARACTER_SHADING[role] || CHARACTER_SHADING.none;
  u.csHueKeep.value = p.hueKeep;
  u.csLift.value = p.lift;
  u.csSss.value.set(p.sss[0], p.sss[1], p.sss[2]);
  u.csSheen.value.set(p.sheen[0], p.sheen[1], p.sheen[2]);
  u.csSheenPow.value = p.sheenPow;
  u.csEnvTint.value = p.envTint;
  const bd = p.band || [0, 0, 0];
  u.csBand.value.set(bd[0], bd[1], bd[2]);
  u.csBandRange.value.set(p.bandLo ?? 0.3, p.bandHi ?? 0.8, 0);
  u.csTexBias.value = p.texBias || 0;
  const al = p.albedo || [1, 1, 1];
  u.csAlbedo.value.set(al[0], al[1], al[2]);
  u.csRoughMin.value = p.roughMin || 0;
  if(u.csSkinGain) u.csSkinGain.value = p.skinGain || 1;
  const bf = p.biasFade || [9000, 10000];
  u.csBiasFade.value.x = bf[0];
  u.csBiasFade.value.y = bf[1];
  mat.userData.csRole = role;
  return true;
}
