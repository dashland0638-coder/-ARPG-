# CHARACTER-REBUILD-004 / DESIGN-FAITHFUL-3D-001

Status: IN PROGRESS (first steps 1-3 done; waiting for Human Decisions 5-7 on the head size, the face start and the stance)

Goal: the swordsman of `swordsman-sheet-3.png` ("全身三面図(基準モデル)") as a 3D model of the same body, face,
hair and costume, on the existing skeleton, motions, weapon, LOD and Three.js loading. The shipping GLB changes only
after every gate G1-G8 passes.

## Done
- Step 1: sheets and the external GLBs re-checked (Blender import of white_mesh_4 / 5), roles fixed (sheet 3 = source).
- Step 2: sheet 3 measured: `tools/blender/rebuild/data/sheet3_landmarks.json`, `tools/blender/rebuild/landmarks.py`,
  outline overlay in `reference_scene.py` (`<tag>-overlay-*`).
- Step 3: `tools/blender/rebuild/faithful_base.py`: reference planes, landmark bars, game joints, cameras.
- Report: `.ai/reports/CHARACTER-REBUILD-004-step1-3.md`, images `.ai/reports/img/CHARACTER-REBUILD-004/`.

## Next (after the decisions)
- Gates G1-G8 with thresholds on the overlay numbers.
- Body / head base on the chosen alignment, then hair, then costume layers 1-7 to the sheet's landmark heights.

## Supersedes
- CHARACTER-REBUILD-003 work item A after stage 3 Round 2 fixes (`52f7a3f`); its Round 3 review was not run.
