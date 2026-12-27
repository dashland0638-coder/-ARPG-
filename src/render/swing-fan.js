/* 近接攻撃の扇の材質(GXR-004-1)。形(どこまで描くか)は呼ぶ側の板の形 = 当たる範囲で決まり、
   ここは板の中を塗るだけなので、範囲の外へは 1 画素も出ない。1 振り = 板 1 枚・描画 1 回。

   ・刃の先頭から順に現れ、後ろから消える(uHead / uTail)。先頭ほど明るい
   ・外の縁は明るい帯、内側は薄い。いちばん外に暗い縁取りを置き、明るい床でも形が読める
   ・出した瞬間から、範囲の輪郭だけは全部うっすら見える(当たりは一瞬なので、どこまで届いたかを読めるように) */
import * as THREE from 'three';

const VS = `
varying vec2 vP;
void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;

const FS = `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uRange, uAngle, uPath, uHead, uTail, uFade, uBand, uFill, uEdge, uPower;
varying vec2 vP;
float hash( float n ){ return fract( sin( n * 12.9898 ) * 43758.5453 ); }
float noise( float x ){ float i = floor( x ), f = x - i; return mix( hash( i ), hash( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }
void main(){
  float r = length( vP ) / uRange;
  float a = atan( vP.x, vP.y ) / uAngle;                       // -1 .. 1
  float along = uPath == 0.0 ? r : a * uPath * 0.5 + 0.5;       // 描き始め 0 -> 終わり 1
  // 先頭と後ろ。突きは足元から先へ伸び、足元から消える
  float drawn = 1.0 - smoothstep( uHead - 0.02, uHead + 0.02, along );
  if ( uHead >= 1.0 ) drawn = 1.0;
  float kept = uTail <= 0.0 ? 1.0 : smoothstep( uTail - 0.12, uTail + 0.12, along );
  float glow = mix( 0.62, 1.0, exp( -max( 0.0, uHead - along ) * 2.2 ) );
  // 縁の帯。荒い縁は内側だけを崩す(外の線 = 範囲は崩さない)
  float band = uBand * uPower;
  if ( uEdge > 1.5 ) band *= 0.55 + 0.9 * noise( a * 9.0 + 3.0 ) * noise( a * 23.0 );
  float rim = smoothstep( 1.0 - band, 1.0 - band * 0.35, r );
  if ( uEdge > 0.5 && uEdge < 1.5 ) rim = max( rim, 0.8 * smoothstep( 0.035, 0.0, abs( r - ( 1.0 - band * 2.1 ) ) ) );
  if ( uPath == 0.0 ) rim = max( rim * 0.8, 0.75 * smoothstep( 0.42, 0.0, abs( a ) ) * smoothstep( 0.1, 0.5, r ) );   // 突きの芯
  float body = uFill * smoothstep( 0.05, 0.9, r );
  float side = ( 1.0 - abs( a ) ) * uAngle * r * uRange;        // 両脇の線までの距離(m)
  float line = max( smoothstep( 0.955, 0.975, r ), smoothstep( 0.07, 0.03, side ) * smoothstep( 0.12, 0.3, r ) );
  float ink = max( body, rim ) * drawn * kept * glow * min( 1.0, uPower );
  float ghost = line * 0.42 * ( 1.0 - uTail );
  float dark = smoothstep( 0.965, 0.985, r ) * max( drawn * kept * 0.65, ghost );
  float alpha = max( max( ink, ghost ), dark ) * uFade;
  if ( alpha < 0.01 ) discard;
  vec3 col = mix( uColor, uHot, clamp( smoothstep( 0.45, 1.0, rim ) * smoothstep( 0.7, 1.0, glow ) * 0.55 * uPower, 0.0, 0.8 ) * drawn );
  col = mix( col, uColor * 0.16, smoothstep( 0.965, 0.985, r ) );
  gl_FragColor = vec4( col, min( 0.95, alpha ) );
  #include <colorspace_fragment>
}`;

const u = value => ({ value });
export function createSwingFanMaterial(){
  return new THREE.ShaderMaterial({
    uniforms: { uColor: u(new THREE.Color(0xffffff)), uHot: u(new THREE.Color(0xffffff)), uRange: u(1), uAngle: u(1), uPath: u(0),
      uHead: u(0), uTail: u(0), uFade: u(1), uBand: u(0.2), uFill: u(0.2), uEdge: u(0), uPower: u(1) },
    vertexShader: VS, fragmentShader: FS, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
