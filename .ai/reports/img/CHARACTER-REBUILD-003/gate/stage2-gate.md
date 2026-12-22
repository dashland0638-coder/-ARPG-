# costume gate: stage2

GLB: `art/characters/warrior/rebuild/warrior_main.glb` (2026-12-13T14:44:38.855Z)

| gate | item | value | limit | pass |
|---|---|---|---|---|
| G7 | LOD0 tris (body + weapon) | 29734 | 30000 | ✓ |
| G7 | LOD1 tris | 9091 | 16000 | ✓ |
| G7 | LOD2 tris | 3408 | 4500 | ✓ |
| G7 | materials | 1 | 1 | ✓ |
| G7 | meshes | 4 | 4 | ✓ |
| G7 | texture max side | 1024 | 1024 | ✓ |
| G7 | GLB bytes | 2421364 | 2800000 | ✓ |
| G7 | in-game tris of one character (LOD1 + 2 x LOD2 + 3 x weapon) | 19825 | 35000 | ✓ |
| G7 | draw calls per frame | 44 | 44 | ✓ |
| G7 | player triangles at game distance | 10437 | 12548 | ✓ |
| G7 | frame time ms (CPU 4x slower, 30-frame mean; recorded) | 139.2 | recorded | ✓ |
| G2 | head ratio (neck-up measure) | 4.4 | 4.11..4.41 | ✓ |
| G4 | LOD1 dihedral median (deg) | 8.2 | 10 | ✓ |
| G4 | LOD1 folds > 60 deg per m2 | 4.3 | 30 | ✓ |
| G4 | LOD0 non-manifold edges | 0 | 0 | ✓ |
| G4 | LOD1 non-manifold edges | 0 | 0 | ✓ |
| G4 | LOD0 loop normals against the face | 55 | 551 | ✓ |
| G4 | LOD1 loop normals against the face | 267 | 955 | ✓ |
| G5 | LOD1 / LOD0 surface area, band 0.0 m | 0.95 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 0.5 m | 0.95 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 1.0 m | 1.03 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 1.5 m | 0.97 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 2.0 m | 1.02 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 2.5 m | 0.98 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | outline seen inside the silhouette (%) | 0.7 | 3 | ✓ |
| G6 | costume active in game | "main" | GLB costume shown | ✓ |
| G6 | page errors | 0 | 0 | ✓ |
| G0 | unit tests failed | 0 | 0 | ✓ |

No threshold failures (images still need review: G1, G3, G6 poses).
