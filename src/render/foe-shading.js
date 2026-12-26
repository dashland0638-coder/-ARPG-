/* ENEMY-VISUAL-UNIFY-001: 敵・ボスの見た目を、キャラクター(VR-1 の素材・CHARACTER-REBUILD-001)と同じ作法へ揃える。
   ・素材: キャラクターの素材の差し込み(character-shading.js)を付け、素材の性質から役割を選ぶ(金属 / 粗い / それ以外)
   ・形: 作られたままの箱の部品を、同じ大きさの面取りした箱へ。分割の粗い丸い部品は同じ形で分割だけ細かく(foe-geometry.js)
   形・色・大きさ・当たり・動き・AI は変えない。透ける部品(霧・残像)・光る部品(目・予兆)・標準以外の素材は触らない。
   1 体につき 1 回だけ(group.userData.foeVisual)。素材・Geometry は共有のまま(同じ物に 2 回付けない) */
import { attachCharacterShading, setCharacterShading } from './character-shading.js';
import { chamferBoxGeometry, chamferShellGeometry, isPlainBox, smoothRoundGeometry } from './foe-geometry.js';

export const FOE_SHADE_ROLES = Object.freeze(['foeSoft', 'foeHard']);

/* 素材の役割(純粋関数。null = 触らない) */
export function foeShadeRole(mat){
  if(!mat || !mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) return null;
  if(mat.transparent && mat.opacity < 0.98) return null;
  if(Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') && !mat.userData.csUniforms) return null;   // 他の差し込み(水面・地面)を持つ素材
  const e = mat.emissive, ei = mat.emissiveIntensity || 0;
  if(e && ei * Math.max(e.r, e.g, e.b) > 0.45) return null;   // 光る部品(目・予兆・霊光)は今のまま
  if((mat.metalness || 0) >= 0.5) return 'metal';
  if((mat.roughness ?? 1) >= 0.8) return 'foeHard';
  return 'foeSoft';
}

/* 敵の Group に 1 回だけ当てる。戻り値は置き換えた箱・素材の数(計測用) */
export function applyFoeVisual(group, makeVec3){
  if(!group || group.userData.foeVisual) return null;
  const out = { boxes: 0, rounds: 0, mats: 0 };
  group.userData.foeVisual = out;
  const seen = new Set();
  group.traverse(o => {
    if(!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.foeFigure) return;
    // 輪郭線・透視の殻(addOutline / addXrayShell)は素材は今のまま。形は、本体の箱を面取りへ替えた時だけ合わせる:
    //  輪郭線 → 面取りの細い面を抜いた殻(押し出した線が稜で割れる元の見え方のまま。2026-08-31 の指示・Out of Scope)
    //  透視   → 本体と同じ面取りの箱(壁越しの影の形 = 本体の形)
    if(o.userData.isOutline || o.userData.isXray || o.userData.outlineOf || o.userData.xrayOf){
      const par = o.parent;
      if(par && par.geometry && par.geometry.userData.foeChamfer && isPlainBox(o.geometry)){
        const p = o.geometry.parameters;
        const g = o.userData.isOutline ? chamferShellGeometry(p.width, p.height, p.depth) : chamferBoxGeometry(p.width, p.height, p.depth);   // 殻の箱の大きさで(xrayGeometry で別の箱を持つ殻も崩さない。同じ大きさなら本体と同じ物)
        if(g) o.geometry = g;
      } else if(par && par.geometry && par.geometry.userData.foeSmooth && smoothRoundGeometry(o.geometry) === par.geometry){
        o.geometry = par.geometry;   // 丸い部品は法線が元から繋がっているので、殻も本体と同じ細かさに
      }
      return;
    }
    if(isPlainBox(o.geometry) && !Array.isArray(o.material)){
      const p = o.geometry.parameters;
      const g = chamferBoxGeometry(p.width, p.height, p.depth);
      if(g){ o.geometry = g; out.boxes++; }
    } else if(!o.geometry.userData.foeSmooth){
      const g = smoothRoundGeometry(o.geometry);
      if(g){ o.geometry = g; out.rounds++; }
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for(const m of mats){
      if(!m || seen.has(m)) continue;
      seen.add(m);
      const role = foeShadeRole(m);
      if(!role) continue;
      if(!m.userData.csUniforms) attachCharacterShading(m, makeVec3);
      if(m.userData.csRole !== role) setCharacterShading(m, role);
      out.mats++;
    }
  });
  return out;
}
