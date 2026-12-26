/* CHARACTER-FACE-REBUILD-001: 顔だけを見比べるページ(face-studio.html)。
   開発サーバーと PR のプレビューだけに出る(vite.config.js)。ゲーム本体・公開版には入らない。
   頭の GLB は tools/blender/nextgen/face_studio.py が書く。?char=warrior|archer|hawkeye|warknight|berserker|mage|archmage|wanderer|rogue&face=old|new&view=front|turn|q45|side&expr=… */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ATLAS_FACE_EXPRESSIONS } from '../core/atlas-face-spec.js';
import { createAtlasFace } from '../render/atlas-face.js';

const BASE = import.meta.env.BASE_URL + 'dev-review/face/';
const CHARS = { warrior: '剣士', archer: '弓師', hawkeye: '鷹の目', warknight: '戦騎士', berserker: 'バーサーカー', mage: '魔法使い', archmage: '魔導士', wanderer: '影の旅人', rogue: '盗賊' };
const FACES = { old: '作り直す前', new: '新しい顔' };
/* 設定画の切り抜き(600×600)で測った位置: 目の線とあご先の y、顔の中心の x(正面)か鼻先の x(斜め・横) */
const VIEWS = {
  front: { label: '正面', az: 0, eye: 327, chin: 522, x: 302 },
  turn: { label: '斜め14°', az: 14, eye: 327, chin: 522, tip: 317 },   // 鷹の目の設定画の向き
  q45: { label: '斜め45°', az: 45, eye: 327, chin: 520, tip: 446 },
  side: { label: '横90°', az: 90, eye: 327, chin: 518, tip: 505 },
};
const LINES = { warrior: { 目: 327, 鼻の下: 402, 口: 455, あご先: 521 }, archer: { 目: 327, 鼻の下: 423, 口: 456, あご先: 520 }, hawkeye: { 目: 327, 鼻の下: 418, 口: 456, あご先: 520 }, warknight: { 目: 327, 鼻の下: 414, 口: 453, あご先: 520 }, berserker: { 目: 327, 鼻の下: 418, 口: 452, あご先: 520 }, mage: { 目: 327, 鼻の下: 419, 口: 456, あご先: 520 }, archmage: { 目: 327, 鼻の下: 419, 口: 454, あご先: 520 }, wanderer: { 目: 327, 覆いの上端: 408, あご先: 520 }, rogue: { 目: 327, 鼻の下: 421, 口: 455, あご先: 520 } };
const ART = { warrior: ['front', 'q45', 'side'], archer: ['front'], hawkeye: ['turn'], warknight: ['front'], berserker: ['front'], mage: ['front'], archmage: ['front'], wanderer: ['front'], rogue: ['front'] };   // 設定画のある向き
const EXPR = ['無表情', '喜び', '驚き', '怒り', '悲しみ', '決意', '目を閉じる', '被弾', '痛み'];
const CHIN_Y = 2.2110, EYE = { warrior: 2.3683, archer: 2.3594, hawkeye: 2.3594, warknight: 2.3650, berserker: 2.3650, mage: 2.3594, archmage: 2.3594, wanderer: 2.3594, rogue: 2.3529 };   // あご先と目の線の高さ(m)。facesculpt.py の行 278.6 / 213.4 に、職ごとの頭の大きさを掛けた値
const q = new URLSearchParams(location.search);
const st = { char: q.get('char') in CHARS ? q.get('char') : 'rogue', face: q.get('face') in FACES ? q.get('face') : 'new', view: q.get('view') in VIEWS ? q.get('view') : 'front', expr: q.get('expr') || 'neutral',
  hair: q.get('hair') !== '0', over: q.get('over') === '1', lines: q.get('lines') === '1', clay: q.get('clay') === '1', spin: 0 };

const $ = s => document.querySelector(s);
const canvas = $('#model canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3a3b44);
scene.add(new THREE.HemisphereLight(0xf4f2ff, 0x9a7f74, 1.25));
const key = new THREE.DirectionalLight(0xfff0e2, 1.35);
scene.add(key, key.target);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
const clay = new THREE.MeshStandardMaterial({ color: 0xb9b2ae, roughness: .7 });
const loaded = {};
let cur = null;

async function load(k){
  if(loaded[k]) return loaded[k];
  const g = (await new GLTFLoader().loadAsync(BASE + k + '.glb')).scene;
  const h = { root: g, face: g.getObjectByName('face'), hair: g.getObjectByName('hair'), mats: new Map() };
  h.ctl = createAtlasFace(h.face);
  g.traverse(o => { if(o.isMesh) h.mats.set(o, o.material); });
  let tip = null;
  const p = h.face.geometry.attributes.position, v = new THREE.Vector3();
  for(let i = 0; i < p.count; i++){ v.fromBufferAttribute(p, i); if(!tip || v.z > tip.z) tip = v.clone(); }
  h.tip = tip;
  return (loaded[k] = h);
}

function draw(){
  requestAnimationFrame(draw);
  if(!cur) return;
  const s = canvas.clientWidth;
  if(canvas.width !== Math.floor(s * renderer.getPixelRatio())) renderer.setSize(s, s, false);
  const V = VIEWS[st.view], az = (V.az + st.spin) * Math.PI / 180;
  // 設定画と同じ倍率: 目の線からあご先までの長さを合わせる
  const EYE_Y = EYE[cur.char], px = (EYE_Y - CHIN_Y) / (V.chin - V.eye), half = 300 * px, cy = EYE_Y + (V.eye - 300) * px;
  Object.assign(cam, { left: -half, right: half, top: half, bottom: -half });
  cam.updateProjectionMatrix();
  // 横は正面が画面の右を向くよう、-x の側から見る
  const d = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)), r = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
  const nose = cur.tip.dot(r), shift = V.tip === undefined || st.spin ? (300 - (V.x || 300)) * px : nose - (V.tip - 300) * px;
  cam.position.copy(d).multiplyScalar(3).addScaledVector(r, shift).setY(cy);
  cam.lookAt(cam.position.clone().sub(d));
  key.position.copy(cam.position).addScaledVector(r, -1.2).add(new THREE.Vector3(0, 1.8, 0));
  key.target.position.set(0, EYE_Y, 0);
  renderer.render(scene, cam);
  document.documentElement.dataset.ready = cur.key + ':' + st.view + ':' + st.expr;
}

async function apply(){
  const k = st.char + '/face_' + st.face, h = await load(k).catch(e => { $('#note').textContent = '読み込めませんでした: ' + e.message; });
  if(!h || k !== st.char + '/face_' + st.face) return;   // 読み込みの間に別の顔が選ばれた
  if(cur && cur !== h) scene.remove(cur.root);
  cur = h;
  h.key = st.char + ':' + st.face;
  h.char = st.char;
  scene.add(h.root);
  h.ctl.set(st.expr, { instant: true });
  h.hair.visible = st.hair;
  h.root.traverse(o => { if(o.isMesh) o.material = st.clay ? clay : h.mats.get(o); });
  $('#views').classList.toggle('over', st.over);
  $('#art').style.opacity = st.over ? $('#mix').value / 100 : 1;
  const art = ART[st.char].includes(st.view);
  $('#art img').hidden = !art;
  if(art) $('#art img').src = BASE + st.char + '/art-' + st.view + '.jpg';
  $('#art span').textContent = art ? '設定画' : 'この向きの設定画はありません';
  $('#model span').textContent = CHARS[st.char] + '・' + FACES[st.face];
  const svg = st.lines ? Object.entries(LINES[st.char]).map(([k, y]) => `<path d="M0 ${y}H600" stroke="#ffd27a" stroke-width="1.5" stroke-dasharray="6 5"/><text x="596" y="${y - 5}" text-anchor="end" font-size="16" fill="#ffd27a">${k}</text>`).join('') : '';
  document.querySelectorAll('svg').forEach(e => { e.innerHTML = svg; });
  document.querySelectorAll('button').forEach(b => { const [k, v] = [b.dataset.key, b.dataset.val]; b.setAttribute('aria-pressed', String(v === undefined ? !!st[k] : st[k] === v)); });
}

function button(row, key, val, label){
  const b = document.createElement('button');
  b.textContent = label;
  b.dataset.key = key;
  if(val !== undefined) b.dataset.val = val;
  b.onclick = () => { if(val === undefined) st[key] = !st[key]; else st[key] = val; if(key === 'view') st.spin = 0; apply(); };
  $(`[data-k="${row}"]`).append(b);
}
Object.entries(CHARS).forEach(([k, l]) => button('char', 'char', k, l));
Object.entries(FACES).forEach(([k, l]) => button('face', 'face', k, l));
Object.entries(VIEWS).forEach(([k, v]) => button('view', 'view', k, v.label));
[['hair', '髪'], ['clay', '粘土(形だけ)'], ['over', '重ねる'], ['lines', '目印の線']].forEach(([k, l]) => button('show', k, undefined, l));
ATLAS_FACE_EXPRESSIONS.forEach((e, i) => button('expr', 'expr', e, EXPR[i]));
$('#mix').oninput = apply;
let grab = null;
$('#views').onpointerdown = e => { grab = [e.clientX, st.spin]; };
addEventListener('pointermove', e => { if(grab) st.spin = grab[1] - (e.clientX - grab[0]) * .4; });
for(const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { grab = null; });
$('#views').style.touchAction = 'pan-y';
apply();
draw();
