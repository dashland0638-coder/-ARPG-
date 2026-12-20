/* CHARACTER-REBUILD-006: the hybrid face (model C). The production swordsman is the code-built (legacy) figure;
   model C keeps all of it (body, costume, hair, plate eyes, mouth line, materials, outlines) and only replaces the
   head mesh's geometry with the one built in Blender (tools/blender/rebuild/hybrid_face.py: the legacy head with the
   rebuilt face's nose / lips / cheeks / chin relief). Test mode only (?dev=1&face=hybrid).

   loadHybridHead(url)   one load per URL (GLTFLoader). The GLB holds the mesh 'HeadHybrid' (head-local, three frame)
                         and empties 'mark_*' (landmarks). status: loading | ready | error
   applyHybridHead(head, geometry, extras)
                         swaps the head mesh's geometry (and its outline shells', which share it) and moves the meshes
                         that sit on the face surface (the mouth line) by the change of the surface under them. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const _cache = new Map();

/* meshName: 'HeadHybrid'(C) | 'HeadTexFace'(D: CHARACTER-REBUILD-007, also carries the face UV) */
export function loadHybridHead(url, meshName = 'HeadHybrid'){
  let e = _cache.get(url);
  if(e) return e.promise;
  e = { url, status: 'loading', geometry: null, marks: {}, error: null, ms: 0, promise: null };
  const t0 = performance.now();
  e.promise = new Promise((resolve) => {
    new GLTFLoader().load(url, (gltf) => {
      e.ms = performance.now() - t0;
      let mesh = null;
      gltf.scene.traverse(o => {
        if(o.isMesh && o.name === meshName && !mesh) mesh = o;
        if(!o.isMesh && /^mark_/.test(o.name)) e.marks[o.name.slice(5)] = o.position.toArray();
      });
      if(!mesh){
        e.status = 'error';
        e.error = 'invalid head: no mesh ' + meshName;
        resolve(e);
        return;
      }
      mesh.updateMatrixWorld(true);
      const g = new THREE.BufferGeometry();
      const src = mesh.geometry.clone();
      src.applyMatrix4(mesh.matrixWorld);   // identity in practice (the mesh sits at the origin)
      g.setAttribute('position', src.getAttribute('position'));
      g.setAttribute('normal', src.getAttribute('normal'));
      if(src.getAttribute('uv')) g.setAttribute('uv', src.getAttribute('uv'));
      else if(meshName === 'HeadTexFace'){ e.status = 'error'; e.error = 'invalid head: HeadTexFace has no UV'; resolve(e); return; }
      g.setIndex(src.getIndex());
      g.computeBoundingSphere();
      g.computeBoundingBox();
      e.geometry = g;
      e.status = 'ready';
      resolve(e);
    }, undefined, (err) => {
      e.ms = performance.now() - t0;
      e.status = 'error';
      e.error = 'failed to load: ' + String(err && err.message || err);
      resolve(e);
    });
  });
  _cache.set(url, e);
  return e.promise;
}

export function hybridHeadState(url){
  return _cache.get(url) || null;
}

const _ray = new THREE.Raycaster();
const _o = new THREE.Vector3(), _d = new THREE.Vector3(0, 0, -1);

/* front z of a geometry (head-local) at (x, y): the nearest hit of a ray along -z from in front */
export function frontZ(mesh, x, y){
  _o.set(x, y, 2);
  _ray.set(_o, _d);
  const hits = _ray.intersectObject(mesh, false);
  return hits.length ? hits[0].point.z : null;
}

/* head: the legacy head mesh. onFace: meshes that are children of the head and sit on its front surface (the mouth
   line): each vertex moves forward / back by the change of the surface at its (x, y). Returns the largest move (m). */
export function applyHybridHead(head, geometry, onFace = []){
  const oldGeo = head.geometry;
  const oldM = new THREE.Mesh(oldGeo), newM = new THREE.Mesh(geometry);
  oldM.material.side = THREE.DoubleSide;
  newM.material.side = THREE.DoubleSide;
  let maxMove = 0;
  for(const m of onFace){
    if(!m || !m.geometry) continue;
    const geo = m.geometry.clone();
    const pa = geo.getAttribute('position');
    for(let i = 0; i < pa.count; i++){
      const x = pa.getX(i) + m.position.x, y = pa.getY(i) + m.position.y;
      const z0 = frontZ(oldM, x, y), z1 = frontZ(newM, x, y);
      if(z0 == null || z1 == null) continue;
      pa.setZ(i, pa.getZ(i) + (z1 - z0));
      maxMove = Math.max(maxMove, Math.abs(z1 - z0));
    }
    pa.needsUpdate = true;
    geo.computeVertexNormals();
    m.geometry = geo;
  }
  head.geometry = geometry;
  head.children.forEach(c => { if(c.userData && c.userData.isOutline && c.geometry === oldGeo) c.geometry = geometry; });
  oldM.material.dispose();
  newM.material.dispose();
  return maxMove;
}
