# costume gate: v4

GLB: `public/models/characters/warrior/warrior_main.glb` (2026-12-13T14:02:22.003Z)

| gate | item | value | limit | pass |
|---|---|---|---|---|
| G7 | LOD0 tris (body + weapon) | 29898 | 30000 | ✓ |
| G7 | LOD1 tris | 9111 | 16000 | ✓ |
| G7 | LOD2 tris | 3382 | 4500 | ✓ |
| G7 | materials | 1 | 1 | ✓ |
| G7 | meshes | 4 | 4 | ✓ |
| G7 | texture max side | 1024 | 1024 | ✓ |
| G7 | GLB bytes | 2790584 | 2800000 | ✓ |
| G7 | in-game tris of one character (LOD1 + 2 x LOD2 + 3 x weapon) | 19793 | 35000 | ✓ |
| G7 | draw calls per frame | 44 | baseline (recorded) | ✓ |
| G7 | player triangles at game distance | 10457 | baseline (recorded) | ✓ |
| G7 | frame time ms (CPU 4x slower, 30-frame mean; recorded) | 141.9 | recorded | ✓ |
| G2 | head ratio (neck-up measure) | 4.26 | 4.11..4.41 | ✓ |
| G4 | LOD1 dihedral median (deg) | 9.9 | 10 | ✓ |
| G4 | LOD1 folds > 60 deg per m2 | 12.6 | 30 | ✓ |
| G4 | LOD0 non-manifold edges | 0 | 0 | ✓ |
| G4 | LOD1 non-manifold edges | 0 | 0 | ✓ |
| G4 | LOD0 loop normals against the face | 551 | baseline (recorded) | ✓ |
| G4 | LOD1 loop normals against the face | 955 | baseline (recorded) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 0.0 m | 0.94 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 0.5 m | 0.86 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 1.0 m | 1.03 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 1.5 m | 0.98 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 2.0 m | 0.99 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 2.5 m | 0.99 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | outline seen inside the silhouette (%) | 2.1 | 3 | ✓ |
| G6 | costume active in game | "main" | GLB costume shown | ✓ |
| G6 | page errors | 0 | 0 | ✓ |

No threshold failures (images still need review: G1, G3, G6 poses).
