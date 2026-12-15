# CHARACTER-REBUILD-004 / DESIGN-FAITHFUL-3D-001

Status: IN_PROGRESS (K0-K7 done; costume stage 2 on the sheet body done: `.ai/reports/CHARACTER-REBUILD-004-D-stage2.md`, its review was stopped when DEC-060 changed the method; 004-E mesh reuse survey + prototype done, Reviewer Round 1 FAIL -> Round 2 PASS (5950a5e): `.ai/reports/CHARACTER-REBUILD-004-E-mesh-reuse.md`). E-10 answered by DEC-059 (A: the head and body as drawn, height 2.64). E-1 / E-2 / E-3 answered by DEC-058 (the sheet
is the only source; head and legs as drawn, skeleton may change; face stays on hold). Steps 1-3, 004-A, 004-B done;
004-C (body re-measure, skeleton / motion plan) done: `.ai/reports/CHARACTER-REBUILD-004-C-body-skeleton-plan.md`.
Independent Reviewer: 004-C Round 1 FAIL (1 blocker, 7 should-fix), Round 2 PASS (0ead541); nits fixed in 9a74283.

Goal: the swordsman of `swordsman-sheet-3.png` ("全身三面図(基準モデル)") as a 3D model of the same body, face,
hair and costume. DEC-058: the skeleton's rest positions follow the sheet; the bone set, the pivot-driven motions,
weapon, LOD and Three.js loading stay as technical constraints. The shipping GLB changes only
after every gate G1-G8 passes.

## Done
- Step 1: sheets and the external GLBs re-checked (Blender import of white_mesh_4 / 5), roles fixed (sheet 3 = source).
- Step 2: sheet 3 measured: `tools/blender/rebuild/data/sheet3_landmarks.json`, `tools/blender/rebuild/landmarks.py`,
  outline overlay in `reference_scene.py` (`<tag>-overlay-*`).
- Step 3: `tools/blender/rebuild/faithful_base.py`: reference planes, landmark bars, game joints, cameras.
- Report: `.ai/reports/CHARACTER-REBUILD-004-step1-3.md`, images `.ai/reports/img/CHARACTER-REBUILD-004/`.

- 004-A: `.ai/reports/CHARACTER-REBUILD-004-A-glb-analysis.md` (part analysis of white_mesh_4 / 5, sheet / wm4 / game
  comparison, measured-volume ring tables). Independent Reviewer: Round 1 FAIL (12 findings), Round 2 PASS
  (71fbcf5); its 4 nits fixed in a35b492.
- 004-B: `.ai/reports/CHARACTER-REBUILD-004-B-dependency.md` (version-pinned costume GLB, no silent fallback).
  Independent Reviewer PASS; should-fixes applied in 8c7d9f1.
- Steps 1-3: Independent Reviewer Round 1 FAIL, Round 2 PASS; nits fixed in 94f3698.
- K0 (a8f8beb), K1 (fb1bfb6), K2 (b4a44e7), K3-K7 and the Round 1 fixes: plan §6. Independent Reviewer K0-K2
  Round 1 FAIL (5 should-fix: skull estimate, records, forearm, stale count, Task file; 5 nits), Round 2 FAIL (K4 lacked
  the battle knight, back stow, foot slide, head turn; 4 nits) -> added in the K4 test-mode E2E. Round 3 FAIL (the
  battle-knight run used the swordsman's clips; 2 nits) -> fixed: upper-job stance/clips, per-clip weapon-floor rule,
  live knee median only logged (stance knee checked in unit test K5, b1df8f4), errors watched on the comparison pages. CI fixes after round 3: 0439cad, b1df8f4.
- Human Decision (2026-12-14, review limit): B = one 4th independent review of the post-round-3 changes only
  (eb46292, 0439cad, b1df8f4); on PASS go on to costume stage 2. Conditions: the sheet body / skeleton is the modelling
  base from now on; normal play and the shipping GLB stay unchanged until the quality gates pass; swordsman and battle
  knight results are kept apart; the face stays on hold. Round 4: PASS (4 nits, fixed).
- Costume stage 2 (silhouette) on the sheet body: `.ai/reports/CHARACTER-REBUILD-004-D-stage2.md`, images
  `.ai/reports/img/CHARACTER-REBUILD-004/stage2/`. Work build only; game and shipping GLB unchanged.

## Agent Decisions
- Stance (revised by DEC-058): the earlier "keep the ankles at +-0.11 m" rested on instruction §8 and is withdrawn.
  The hip joints follow the sheet's leg centres (+-0.17 m at the crotch); the feet set apart (+-0.25 m) is matched in
  the idle pose (004-C K1 / K4).
- Frame B for the sheet body: sole 0, the dressed figure's hair MASS top (row 91.5, under the ahoge loop) = the work
  model's hair top 2.64. Keeps the size on screen, camera and level scale (004-C §1).
- The mannequin gives only the body below the chin (fractions of its chin -> sole span, and widths at the same scale);
  the dressed figure gives the head. Joints carry +-0.045 m (the fingertip cross-check), not only the +-0.024 reading.
- The ankle pivot stays at 0.08 (the joint is hidden in the boot; foot IK and ground contact use it).
- Sequencing: BUILD.warrior changes only in the change that ships the new GLB (004-C K8); before that the sheet row is
  used through a dev switch, and costume attach refuses a GLB whose rest pose does not match the body (K0).
- DEC-059 conditions 4 / 5: 頭頂 = the hair MASS top (2.640, the height and the top of the head count); the ahoge loop
  (2.693) is counted in neither, recorded separately; 頭蓋 = the skull top estimated from the eye line with the bald
  reference's eye fraction 0.390 (2.630), moved down 0.028 because the same fraction puts the hair panel's skull above
  its hair top -> 2.602 (upper bound, +0 / -0.033); 顎 = 2.212. Head count 6.17 (ahoge counted in 5.60, DEC-040 style 6.68). The K1 row: stature = skull top, headR = (skull - chin) / 2, hairR = head top - head centre.
- K1 row construction (plan §2 table): hipY = the drawn belt centre 1.573 (the mannequin's narrowest waist is 9 cm
  higher; the torso bends 9 cm below the anatomical waist); pelvis spans belt -> crotch; height = collar - hipY and
  shoulderFrac = (shoulder joint - hipY) / height; hipR from the thighs' outer width at the crotch row (the hip row
  alone fails stanceW + thigh <= hipR x 1.10); hip joint = crotch + 0.0676 (game constant, not drawn); wrist = the
  mannequin wrist (dressed fingertip cross-check differs 4.5 cm, inside the +-0.045 band).
- K5: the sheet body's stride = the class stride x leg-length ratio (x1.11), dev only; written into GAIT_PROFILES at K8.
- Side-view overlay anchored on the boot shaft (20-30 cm), not the boots' midpoint (Reviewer round 1).
- Stage 2: the costume is carried onto the sheet body by a landmark remap (`sfchar/body_remap.py`) instead of
  retyping its ~180 literal heights; the builders keep current-body metres until K8 / stage 7, when they can be
  rewritten in sheet-body metres with the remap baked in.
- Stage 2: below the knee and for the coat hem, the costume takes the sheet's costume heights (boot top 0.38, cuff
  0.49-0.555, hem 0.64), not the body's knee stretch; widths are sized to the sheet's costume (coat at the hands'
  height, the pants' ruler widths), not to the mannequin's hip / shoulder ratios, which pushed the coat into the hands
  and the pants through the coat.
- Stage 2: the overlay is judged in the drawn pose (arms 13 deg, legs 4 deg out; comparison render only), and also
  kept in the rest pose. G3's idle arms on the sheet body = the game idle directions + 5 deg (the drawn pose).
- Stage 2: the current-body build of the costume is no longer kept fitting (the pants are sized to the sheet's leg
  centres); only `--body sheet` is a target.

- 004-E (DEC-060): white_mesh_4's surface is the costume (voxel remesh 7 mm, smoothed, head cut at 2.245, 13,000 tris),
  carried onto the sheet skeleton by an armature at wm4's estimated joints (`WM4_JOINTS`, bone heat) posed onto the
  sheet bones; the same heat weights skin it in game (bone names match). Rule weights are not used for it: on one
  connected surface they break at the region borders.
- 004-E: the back half of wm4's coat is drawn 0.70x towards the axis from the hem to the chest (side overlay +0.07-0.11
  m back), the torso above the belt is shortened so wm4's collar top 2.24 lands on the sheet's 2.19, and the hand bones
  deform only during the retarget (hand length kept), their weight folded into the forearm after.
- 004-E: no body surface is made under wm4's coat (hollow, closed at the front); the wm4 hip sword (sheet's one-handed
  sword) is cut in stage 3 to keep DEC-057 (greatsword only). G3 (layer pairs) does not apply to one surface; stage 3
  rebuilds its pairs when the inner layers come back.
- 004-E: white_mesh_5's hair (face, neck, base cut) is thickened 8 mm, voxel-remeshed 6 mm into closed lock volumes and
  decimated to ~4,000 tris (shards at 31,000 faces without it); the hair behind the head is drawn in by 0.13 m (crown)
  to 0.19 m (nape) to the sheet's side outline; its mass top is put on 2.64 and the ahoge on the sheet's 2.693.
  `costume-gate.mjs` G2 (Reviewer Round 1): the hair-mass top is measured in the GLB with the row-width rule
  (`measure_proportions.py`, ahoge not counted, 004-C §1) against 2.64; an ahoge, when present, is a separate item
  against 2.693.
- 004-E: LOD1 of warrior_wm4 is 0.45 (the folds facet at 0.32); G4 LOD1 still fails (16.9 deg) and the GLB is 3.4 %
  over: proposed fixes are stage 5 / 6 items (report §8), not loosened gates.

## Escalation
E-1 / E-2 / E-3 (head ratio, leg ratio, face start): answered by DEC-058 (`.ai/decisions/DEC-058-sheet-is-body-source.md`),
replacing the earlier "E-1: A, E-2: A". The texts stay in `.ai/reports/CHARACTER-REBUILD-004-step1-3.md`.

E-10 (head size): answered by DEC-059 (A). The question text stays in the 004-C report history (git).

## Next
- 004-E: Human review of the prototype; then stage 3 on the wm4 surface (report §8): layers by
  surface selection, low collar + hanging hood, fingerless gloves + arm boards, boot straps, cut the hip sword.
- Stage 5 (motion item from stage 2): the game's idle / walk on the sheet body hang the arms about 8 deg out, which
  puts the hands on the coat at the hips; add an arm offset for the sheet body (dev, like the K5 stride) so the idle
  matches the drawn 13 deg, and check it in the game. Also per-part LOD budgets (G5 band 0.5-1.0 m: 0.77) and the
  LOD0 triangle margin (29,978 / 30,000).
- K8 with costume stage 7: ship the new GLB and switch BUILD.warrior in the same change.

## Supersedes
- CHARACTER-REBUILD-003 work item A after stage 3 Round 2 fixes (`52f7a3f`); its Round 3 review was not run.
- Costume stage 2's procedural ring build (warrior_main / warrior_costume `--body sheet`) is superseded as the
  rebuild path by 004-E (DEC-060); the tools stay (the head, hair and neck are still built by warrior_main).

## 004-E2 head / hair re-evaluation (Human: 004-E 追加修正)

- Report: `.ai/reports/CHARACTER-REBUILD-004-E2-head.md`; tool `tools/blender/rebuild/head_survey.py`.
- Agent decisions:
  - The head is placed from sheet 3's side view (nose front 0.251 m before the boot shafts): head, face parts and the
    top of the neck move together; the head bone is unchanged (motions unchanged).
  - wm5 hair is aligned on wm5's own nose; `pull_back` removed; only the nape is swung in (below 2.42).
  - wm4's head is not reused: at the sheet's head size its skull outline does not match (report §2).
  - Back hair: combed down (13 trials); hair 8,500 tris.
  - Collar / hood rim: arm weights moved to the waist above the shoulders (they rose 0.06 when the arms came down).
- Next: Stage 3 (costume layers) on this head position; first item: low inner collar + hood back (the neck shows).

## 004-F / F2 face rebuild (Human: 004-F 顔の本格再構築を承認; F2 顔面立体構造の修正)

- Report: `.ai/reports/CHARACTER-REBUILD-004-F-face.md`; tools `tools/blender/rebuild/sheet_face.py` (build),
  `tools/blender/rebuild/face_review.py` (review images).
- Agent decisions:
  - Source: swordsman sheet 4's wire head (front / side) for shape, its colour views for eyes, brows and colour;
    the printed ratios disagree with the drawing and are not used. wm5's face and variant F are not used.
  - F2: nose, lips and chin are no longer separate shapes blended onto the face; they are the face surface itself
    (a traced centre-line side profile spread sideways), with local reliefs for the nose wings and cheeks.
  - The face front (rows 205-281) gets one mesh subdivision and the nose / mouth (rows 236-263) a second; the base
    head grid went 16 -> 12 to stay in budget (the skull is under the hair).
  - Hair: decimation target 7,000 tris (code default was 9,500 before F) for the triangle and file budgets; stray detached fragments (< 12 vertices) are dropped (one hung
    in front of the nose). The locks are otherwise unchanged; the head position is unchanged.
  - Review renders set Cycles' shadow-terminator offsets (a render artifact on coarse smooth meshes); the geometry
    is unchanged.
  - F3: the nose bridge and the profile below the nose follow the colour side view (the wire trace had the mouth
    3-9 px too far forward; the colour view is the design). The eyes' inner corners move out to the colour front's
    spacing; shape, tilt, lids and iris kept.
  - F3 round 2 (after Reviewer round 1 FAIL): lips are volumes in the surface with a parting groove, a vertex-mask
    tint ('sf_lip', used by the bake, removed before export) and a thin dark line ray-cast onto the mesh; nose wings,
    alar crease and nostrils as reliefs; chin and jaw widths from the wire front (U, not V) plus a lower-cheek
    relief; eye x 29.75 / w 33.5 so the rendered eye measures 15-44 px (gap/width 1.05 vs the sheet's 1.02).
  - face_review.py adds face-eline.jpg and face-eyes.jpg; eye corners are measured on the render, not constants.
  - The hair's UV uses a spherical projection (sfchar/bake.py 'sphere'): its angle-based unwrap spread to 60 units
    at some decimation targets and the GLB went to 4.6 MB.
  - F3 round 3 (after Reviewer round 2 FAIL): thin tapered mouth line on the mesh plus a soft parting shade; narrower
    nose ridge and wings, nostril shade; lash wing halved; hair triangulated + non-manifold cleanup (exporter made a
    4-face edge); hair target 6,900 (file budget). Reviewer round 3 FAIL (lip tint lost: the mask was read as
    luminance) -> fixed (channels read separately) and the mouth line's depth median-filtered. A 4th review needs a
    Human Decision (§17.3, review cap).
  - Round 4 (Human-approved limited review, 892f706): FAIL (mouth corner still broken; report claimed it fixed).
    Round 5 (Human Decision A): the mouth line is now a band of the face mesh between two cuts along the parting
    (seam() / mouth()), not a tube projected onto it; lip colour pinker; mouth close-up images added to face_review.
