# costume gate: wm4-proto

GLB: `art/characters/warrior/rebuild/warrior_wm4_sheet.glb` (2026-12-14T09:00:33.089Z)

| gate | item | value | limit | pass |
|---|---|---|---|---|
| G7 | LOD0 tris (body + weapon) | 22787 | 30000 | ✓ |
| G7 | LOD1 tris | 9644 | 16000 | ✓ |
| G7 | LOD2 tris | 2540 | 4500 | ✓ |
| G7 | materials | 1 | 1 | ✓ |
| G7 | meshes | 4 | 4 | ✓ |
| G7 | texture max side | 1024 | 1024 | ✓ |
| G7 | GLB bytes | 2896436 | 2800000 | ✗ |
| G7 | in-game tris of one character (LOD1 + 2 x LOD2 + 3 x weapon) | 18642 | 35000 | ✓ |
| G2 | hair-mass top (m) | 2.64 | 2.64 +-0.02 | ✓ |
| G2 | ahoge top (m) | 2.693 | 2.693 +-0.02 | ✓ |
| G4 | LOD1 dihedral median (deg) | 16.9 | 10 | ✗ |
| G4 | LOD1 folds > 60 deg per m2 | 32.1 | 30 | ✗ |
| G4 | LOD0 non-manifold edges | 0 | 0 | ✓ |
| G4 | LOD1 non-manifold edges | 0 | 0 | ✓ |
| G4 | LOD0 loop normals against the face | 1771 | baseline (recorded) | ✓ |
| G4 | LOD1 loop normals against the face | 1746 | baseline (recorded) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 0.0 m | 0.99 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 0.5 m | 0.99 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 1.0 m | 1 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 1.5 m | 1 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 2.0 m | 0.98 | 0.8 (bands < 0.05 m2 skipped) | ✓ |
| G5 | LOD1 / LOD0 surface area, band 2.5 m | 0.97 | 0.8 (bands < 0.05 m2 skipped) | ✓ |

Failures:
- G7 GLB bytes: 2896436 (limit 2800000)
- G4 LOD1 dihedral median (deg): 16.9 (limit 10)
- G4 LOD1 folds > 60 deg per m2: 32.1 (limit 30)
