# CHARACTER-REBUILD-004-D: costume stage 2 (silhouette) on the sheet body

Human Decision (2026-12-14): after the round-4 review PASS, go on to costume stage 2. Conditions: the sheet body /
skeleton is the modelling base from now on; normal play and the shipping GLB stay unchanged until the quality gates
pass; swordsman and battle-knight results are kept apart (stage 2 is the swordsman only); the face stays on hold.

Nothing in the game changed: no game code, `BUILD.warrior` and `public/models/characters/warrior/warrior_main.glb`
are as they were. The output is the work build `art/characters/warrior/rebuild/warrior_main_sheet.{blend,glb}`
(git-ignored), made with `build_character.py warrior_main --body sheet` (refused with `--ship` until K8).

Images and numbers: `.ai/reports/img/CHARACTER-REBUILD-004/stage2/`.

## 1. Method

The costume builders (`warrior_main.py`, `warrior_costume.py`) are written in metres against the current body. On the
sheet body (rig_warrior_sheet, DEC-059) they first left the costume at the old heights (bare neck, boots and pant hems
at the old knee: `before-after-turnaround.jpg`, top row). Instead of retyping ~180 literal heights, `sfchar/body_remap.py`
carries every vertex from the current body to the sheet body through the landmarks both have, then the parts are
weighted and bound to the sheet skeleton:

| region | parts | height | width (x) | depth (z) |
|---|---|---|---|---|
| head | head, face, hair | one scale 0.703 about the chin (sheet hair-mass top 2.64 and chin 2.212) | same | same |
| neck | Neck | shoulder -> chin onto the sheet's (longer neck) | torso -> head scale | torso's at the base, own at the chin |
| torso | coats, inner, cape, hood, belts, gear | sole / ankle / crotch / hip joint / belt / shoulder; above the shoulder shifted, not stretched; coat skirts below the crotch to the sheet's hem (0.70 -> 0.64) | 1.10 at the hem, 1.06 at 0.95, 1.05 at the hip joint, 0.903 at the shoulder (arm-centre ratio) | shallower above the waist (x0.72 at the shoulder, back to 1 at the collar) about z 0.20; skirts deeper toward the hem (x1.17 about the back) |
| pants seat | PantsSeat | torso | torso, blended into the legs below the hip joint | torso |
| legs | pant legs, cuffs, shins, boots | sheet costume heights: cuff 0.49-0.555, boot top 0.38, shin 0.34-0.53 | moved to the sheet's leg centre (0.169), widths kept | kept |
| arms | sleeves, gloves, arm boards | shoulder / elbow / wrist; the hand scaled about the wrist to the sheet's hand length (y x1.83, x/z x1.35), eased in over +-3 cm | x0.903 (arm axis onto 0.271) | the torso's forward shift; its scale at the shoulder, eased out to the elbow |

The coefficients come from three readings of sheet 3, all in frame B (sole 0, hair-mass top 2.64):
- the body landmarks of `sheet-body.json` (004-C),
- the costume heights read on a 0.1 m ruler drawn over the sheet (`ruler-*.jpg`): boot top 0.38, bare shin 0.38-0.49,
  ribbed cuff 0.49-0.55, the pants' balloon fullest about 0.62-0.65, mantle hem about 0.60-0.70, outer sleeve hem
  1.40-1.48, hood 2.22 -> point 1.93 and 0.63 m wide, collar top about 2.19,
- the outline overlay (`reference_scene.py --frame sheet`): band-by-band left / right edges of the model against the
  sheet's figure.

Costume shapes redesigned to the sheet in this stage (their heights stay in current-body metres, carried by the remap):
- **Pants** (`PANT_LEG`): each leg about 0.31 m wide round the sheet's leg centre and 0.38 m deep at the balloon, almost
  even inside and out; was 0.36 m wide with the fullness outward (sheet ruler: 0.31 / 0.38). Cuff 0.18 m wide,
  0.24 m deep.
- **Bare shins** (`build_shins`, new): skin between the boot top and the cuff (sheet 3 shows them; 2 parts, 24 faces).
- **Hood** (`build_hood`): short, resting on the shoulders (2.22 -> 1.93), was hanging to the waist (2.06 -> 1.585 on
  the current body). The collar is up to the sheet's 2.19.
- **Cape shoulders / sleeve head**: the cape's upper rows and the sleeve head narrower, so the shoulders slope down
  from the collar as drawn (sheet +-0.31-0.33 m at the shoulder band).

## 2. G1 silhouette (sheet 3, same scale, sole and chin aligned)

`g1-sheet3-{front,q30,side,back}.jpg`: sheet left, model right, joint guides of the sheet skeleton.
`overlay-drawn-*.jpg`: the model's outline on the sheet. The sheet draws the arms 13 deg out from the body and the feet
apart (leg centres 0.337 m at the crotch, 0.506 m at the ankles, 4 deg); the rig's rest pose hangs them straight. The
"drawn" overlays pose the arms 13 deg and the legs 4 deg out about the shoulder / hip joints (comparison render only,
`--arms 13 --legs 4`); `overlay-rest-*` are the rest pose.

Model edge minus sheet edge (m; + = the model's edge further screen-right; in the side view screen-left is the front).
Bands are carried to the sheet body's landmarks (`--frame sheet`):

| band (m) | front L / R | side front / back | back L / R |
|---|---|---|---|
| shoulder 1.95-2.03 | -0.02 / +0.07 | -0.01 / +0.01 | -0.05 / +0.04 |
| chest 1.77-1.84 | +0.02 / +0.03 | +0.04 / -0.00 | -0.02 / +0.01 |
| waist 1.53-1.62 | +0.05 / +0.00 | +0.07 / +0.02 | +0.02 / -0.03 |
| hip 1.23-1.36 | +0.07 / +0.02 | +0.03 / -0.01 | -0.01 / -0.01 |
| hem 1.05-1.14 | +0.03 / +0.06 | +0.07 / +0.01 | -0.04 / +0.02 |
| thigh 0.97-1.05 | +0.04 / +0.02 | +0.06 / -0.01 | -0.03 / -0.03 |
| knee 0.74-0.82 | +0.06 / +0.03 | +0.01 / -0.07 | -0.05 / -0.05 |
| calf 0.39-0.53 | -0.00 / -0.10 | +0.03 / -0.17 | +0.06 / -0.01 |
| ankle 0.11-0.22 | +0.02 / +0.06 | +0.05 / +0.00 | -0.08 / +0.03 |

Every band is within 0.08 m except front calf right (-0.10) and side calf back (-0.17): both are the sheet's sword
scabbard, which hangs at the left hip with its tip at the calves (the GLB's sword is hidden in the comparison; the game
carries it in the hand). Side waist front +0.07: the sheet's sword hilt in front of the belt.
Before this stage (`st2b`, the first remap): shoulder up to +0.21 at the back (hood), waist 0.14, hip 0.20, coat hem
0.2 m too high.

Head: hair-mass top 2.64 and chin 2.212 by construction (G2 in the gate checks the top: 2.64). The face is the
variant F placeholder (Human Decision 4 = C), carried at the sheet's head size; it is not judged.

Known differences, left for later stages (not silhouette):
- The sheet's outer sleeves are wider cape sleeves (hem about 1.11 m across at 1.5 m with the arms out); with the
  arms at 13 deg the bands match (chest / waist / hip within 0.07), the bell's own shape is stage 3 detail.
- Colours and baked materials (the pale skin in the gate renders, the brown values): stage 6.

## 3. Gates of stage 2 (plan §3 table)

| gate | stage-2 check | result |
|---|---|---|
| G1 silhouette | overlays above, front / q30 / side / back | within 0.08 m except the sheet's sword (Reviewer judges) |
| G2 volume | widths and depths by band (`overlay-*.json`), hair-mass top | top 2.64 ✓; band table above |
| G3 layers | `layer_check.py --body sheet`: 114 pairs, 110 tested | PASS (0 over), `g3-layers.json` |
| G4 mesh (LOD0) | `surface_audit.py` | non-manifold 0 (LOD0 / LOD1), LOD1 dihedral median 8.3 deg (<= 10), folds 5.5 /m2 (<= 30) ✓ |
| G5 see-through (once, coarse) | LOD1 / LOD0 area by height band | 0.5-1.0 m band 0.77 (limit 0.8; the narrower pants and longer coat lose area in the uniform decimate). Recorded; the decision is stage 5 (per-part LOD budgets) |
| G6 poses | `pose_check.py` (`pose-front.jpg`, `pose-side.jpg`) | no tears at shoulders, hips, knees; the coat covers the stepping legs |
| G7 (light) | build report | LOD0 29,978 / 30,000 tris (body + weapon), LOD1 9,172, LOD2 3,436, 1 material, 4 meshes, 2.55 MB / 2.8 MB |
| G0 | `npm run test:unit` | 0 fail |

`gate.md` / `gate.json`: `costume-gate.mjs --body sheet --no-game` (G2 / G4 / G5 / G6 / G7).

G3 on the sheet body:
- The idle arms keep the game's idle joint directions with the sheet's shoulder and arm lengths (the rig is
  pivot-driven: the clips set angles), swung 5 deg further out (= the drawn 13 deg). With the game's idle as it is
  (about 8 deg out) the hands come to rest on the coat at the hips (38 pairs failed in the first run), because the
  sheet body's shoulders are narrower (0.271) and its coat is at the hips where the hands hang. This is a motion item:
  an arm offset for the idle / walk on the sheet body, stage 5 (Task file).
- BootShaft / PantCuff now cover nothing (bare shin between them, as drawn) and are reported as not tested; the shins
  are checked inside the cuff and the boot top instead (4 new pairs). Head / HoodCollar and InnerNeck / Head also cover
  nothing on the sheet body (the collar is under the chin).

## 4. Tool changes

- `sfchar/body_remap.py` (new): the remap; its coefficients and their sources are in the file.
- `build_character.py --body sheet`: models on the current spec, remaps, weights / binds on the sheet spec.
- `rebuild/layer_check.py --body sheet`; 4 shin pairs; the sheet-body note in EXPECTED.
- `rebuild/reference_scene.py --frame sheet` (sheet chin 2.212, sheet joint guides, bands carried to the sheet body's
  landmarks), `--arms DEG`, `--legs DEG` (comparison pose).
- `character-pipeline/costume-gate.mjs --body sheet` (mesh names, G2 = hair-mass top; needs `--no-game`).

The costume source is now sized for the sheet body: built on the current body without `--body sheet`, the new pant
legs overlap between the knees (the current hips are 0.11 apart). The current-body work build is not a target any more
(DEC-059 / Human Decision: the sheet body is the base); the shipped GLB is untouched.

## 5. Next

- Independent Reviewer of stage 2 (design: G1 / G2; technical: G3-G7).
- Stage 3: inner / belts / harness / pouches / frog / gloves / arm boards on the sheet body; the outer sleeve's bell
  shape; boot details.
- Stage 5: the idle / walk arm offset on the sheet body (motion), per-part LOD budgets (G5 band 0.5-1.0 m), the
  triangle budget (LOD0 is at 29,978 / 30,000).
