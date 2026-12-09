/* CAMERA-VISUAL-REBUILD-001: 背面カメラとキャラの間に入った壁を、その部分だけ透かす。

   新しい Material の種類は作らない。MeshStandardMaterial の onBeforeCompile で、フラグメントの最初に
   「カメラ → 注視点の円錐の中ならディザで捨てる」数行を差し込むだけ(character-shading.js と同じ作法。
   プログラムは全素材で 1 つを共有: customProgramCacheKey)。

   ■ 透かすのは遮っている所だけ
   円錐はカメラ(半径 radiusCam)から注視点(半径 radiusFocus)へ細くなり、注視点より奥(t > 0.97)は
   触らない。キャラの向こうの壁・床・家具は透けない。縦は 1/0.6 倍に伸ばした楕円で、胸の高さの注視点から
   足元と頭まで入る。

   ■ カメラが壁の向こうにいる時(背面カメラが壁際で寄りすぎないよう、壁の外まで下がった時)
   カメラから部屋の側の壁の面までの距離(near)の手前は、円錐の外も含めて全部抜く(断面図のように壁を取り去る)。
   壁の外側の暗い面が画面を覆わない。near は呼ぶ側が当たり判定の箱から求める(壁が無ければ 0)

   ■ ちらつかない
   捨てるかどうかは画面の画素ごとに固定の値(interleaved gradient noise)と比べる。縁は smoothstep で
   ぼかし、強さ(amount)は呼ぶ側が時間で動かす(core/explore-camera.js stepSeeAmount)。
   影(shadow map)は別の深度シェーダで描くので、透かした壁も影は今までどおり落ちる。

   THREE に依存しない(uniform は {value} の素のオブジェクト。vec3 は {x,y,z})。unit テストで差し込みを確かめる */

export const SEE_THROUGH_KEY = 'cvr1-see-through';

/* 全素材で共有する uniform。値を書き換えれば、透かす全ての壁に効く */
export function createSeeThroughUniforms(){
  return {
    stCam:    { value: { x: 0, y: 0, z: 0 } },
    stFocus:  { value: { x: 0, y: 0, z: 0 } },
    stRadius: { value: { x: 1.1, y: 2.6 } },   // x = 注視点の側, y = カメラの側
    stAmount: { value: 0 },
    stNear:   { value: 0 },   // カメラが壁の向こうにいる時、カメラから部屋の側の壁の面までの距離(その手前を全部抜く)
  };
}

const VERT_HEAD = 'varying vec3 vStWorld;';
const VERT_BODY = [
  '#include <project_vertex>',
  '  {',
  '    vec4 stW = vec4( transformed, 1.0 );',
  '    #ifdef USE_INSTANCING',
  '      stW = instanceMatrix * stW;',
  '    #endif',
  '    vStWorld = ( modelMatrix * stW ).xyz;',
  '  }',
].join('\n');

const FRAG_HEAD = [
  'varying vec3 vStWorld;',
  'uniform vec3 stCam;',
  'uniform vec3 stFocus;',
  'uniform vec2 stRadius;',
  'uniform float stAmount;',
  'uniform float stNear;',
].join('\n');

const FRAG_BODY = [
  '#include <clipping_planes_fragment>',
  '  if ( stAmount > 0.001 ) {',
  '    vec3 stAB = stFocus - stCam;',
  '    float stN = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );',
  '    if ( stNear > 0.0 ) {',
  '      float stDepth = dot( vStWorld - stCam, stAB ) / max( length( stAB ), 1e-4 );',
  '      if ( ( 1.0 - smoothstep( stNear - 0.3, stNear, stDepth ) ) * stAmount > stN ) discard;',
  '    }',
  '    float stT = clamp( dot( vStWorld - stCam, stAB ) / max( dot( stAB, stAB ), 1e-4 ), 0.0, 1.0 );',
  '    if ( stT < 0.97 ) {',
  '      vec3 stD = ( vStWorld - ( stCam + stAB * stT ) ) * vec3( 1.0, 0.6, 1.0 );',
  '      float stR = mix( stRadius.y, stRadius.x, stT );',
  '      float stK = ( 1.0 - smoothstep( stR * 0.55, stR, length( stD ) ) ) * smoothstep( 0.97, 0.82, stT ) * stAmount;',
  '      if ( stK > stN ) discard;',
  '    }',
  '  }',
].join('\n');

/* 頂点・フラグメントの文字列に差し込む(テスト用に分けてある)。差し込み先が無ければ元のまま */
export function injectSeeThrough(vertexShader, fragmentShader){
  let v = vertexShader, f = fragmentShader;
  if(v.includes('#include <project_vertex>') && f.includes('#include <clipping_planes_fragment>')){
    v = v.replace('void main() {', VERT_HEAD + '\nvoid main() {').replace('#include <project_vertex>', VERT_BODY);
    f = f.replace('void main() {', FRAG_HEAD + '\nvoid main() {').replace('#include <clipping_planes_fragment>', FRAG_BODY);
  }
  return { vertexShader: v, fragmentShader: f };
}

/* material に透過を付ける。同じ material に二度付けない。既存の onBeforeCompile があれば後に続ける */
export function attachSeeThrough(material, uniforms){
  if(!material || material.userData.seeThrough) return material;
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.userData.seeThrough = true;
  material.onBeforeCompile = function(shader, renderer){
    if(typeof prev === 'function') prev.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    const r = injectSeeThrough(shader.vertexShader, shader.fragmentShader);
    shader.vertexShader = r.vertexShader;
    shader.fragmentShader = r.fragmentShader;
  };
  material.customProgramCacheKey = function(){
    const base = typeof prevKey === 'function' ? prevKey.call(this) : '';
    return base + '|' + SEE_THROUGH_KEY;
  };
  material.needsUpdate = true;
  return material;
}

/* 毎フレーム: カメラと注視点、強さを書く(割り当てなし) */
export function setSeeThrough(uniforms, cx, cy, cz, fx, fy, fz, amount, near){
  const c = uniforms.stCam.value, f = uniforms.stFocus.value;
  c.x = cx; c.y = cy; c.z = cz;
  f.x = fx; f.y = fy; f.z = fz;
  uniforms.stAmount.value = amount > 0 ? Math.min(1, amount) : 0;
  uniforms.stNear.value = near > 0 ? near : 0;
}
