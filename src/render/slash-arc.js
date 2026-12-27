/* 近接攻撃の斬撃の光の材質(GXR-004-1)。形は core/slash-arc.js。1 振り = メッシュ 1 つ・描画 1 回。
   塗りは平らな 3 色(内側の濃い色・主の色・刃先の芯)で、縁は硬い。先頭が走り、尾は筋に沿ってちぎれて消える */
import * as THREE from 'three';

const VS = `
attribute float layer;
varying vec2 vUv;
varying float vL;
void main(){ vUv = uv; vL = layer; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;

const FS = `
uniform vec3 uColor, uHot, uShade;
uniform float uHead, uTail, uEdge, uSeed;
varying vec2 vUv;
varying float vL;
float hash( vec2 p ){ return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float noise( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main(){
  float u = vUv.x, v = vUv.y;
  if ( vL > 0.5 ) {                                              // 床を走る衝撃: 正面から左右へ
    float s = abs( u * 2.0 - 1.0 ), go = clamp( ( uHead - 0.6 ) / 0.4, 0.0, 1.0 ) * 1.05;
    float n = noise( vec2( u * 26.0 + uSeed, v * 2.0 ) );
    float a = step( s, go ) * smoothstep( 0.0, 0.08, ( 1.0 - uTail ) - n * 0.85 );
    if ( a < 0.02 ) discard;
    gl_FragColor = vec4( mix( uColor, uHot, step( 0.62, v ) ), a * 0.9 );
  } else {
    // 筋: 通り道に沿って長く伸びた模様。尾から順に、筋ごとにちぎれる
    float rag = uEdge > 1.5 ? 1.25 : 0.85;
    float n = noise( vec2( u * 5.0 + uSeed, v * 7.0 ) ) * 0.65 + noise( vec2( u * 9.0 - uSeed, v * 19.0 ) ) * 0.35;
    float left = min( ( u - uTail * 1.35 ) / 0.42 + 0.25, 0.35 + u / 0.32 );
    float a = smoothstep( 0.0, 0.07, left - n * rag );
    a *= 1.0 - smoothstep( uHead - 0.012, uHead, u ) * step( uHead, 0.999 );
    if ( a < 0.02 ) discard;
    float lead = smoothstep( 0.30, 0.0, uHead - u );
    vec3 col = mix( uShade, uColor, smoothstep( 0.26, 0.32, v + n * 0.12 ) );
    col = mix( col, uHot, smoothstep( 0.80, 0.84, v + lead * 0.22 - n * 0.06 ) );
    gl_FragColor = vec4( col, a * 0.97 );
  }
  #include <colorspace_fragment>
}`;

const u = value => ({ value });
export function createSlashMaterial(){
  return new THREE.ShaderMaterial({
    uniforms: { uColor: u(new THREE.Color()), uHot: u(new THREE.Color()), uShade: u(new THREE.Color()), uHead: u(0), uTail: u(0), uEdge: u(0), uSeed: u(0) },
    vertexShader: VS, fragmentShader: FS, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
  });
}
export function createSlashGeometry(shape){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(shape.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(shape.uv, 2));
  g.setAttribute('layer', new THREE.Float32BufferAttribute(shape.layer, 1));
  g.setIndex(shape.index);
  g.computeBoundingSphere();
  return g;
}
