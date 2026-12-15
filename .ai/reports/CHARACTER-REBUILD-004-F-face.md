# CHARACTER-REBUILD-004-F / F2 / F3: the swordsman's face from the sheet

Work model only: `build_character.py warrior_wm4 --body sheet` writes `art/characters/warrior/rebuild/` (git-ignored).
The game, `BUILD.warrior` and the shipped GLB are unchanged. PR #171 stays a draft.

Images: `.ai/reports/img/CHARACTER-REBUILD-004/face/`; numbers: `face-review.json`, `face-gate.json` there.
All px below are the sheet's wire-head px (2.514 mm each).

## 1. Sources

| What | Source | Use |
|---|---|---|
| Skull, face outline, front widths | swordsman sheet 4, wire head front / side | shape (the printed ratios disagree with the drawing: not used) |
| Nose bridge and everything below the nose (F3) | sheet 4 colour side view, scaled into wire px about the eye row and nose tip (x1.31), read row by row | side profile |
| Eye corners (F3) | sheet 4 colour front: inner 11.5 / outer 34.0 colour px off the centre line (both eyes averaged) | eye spacing |
| Iris, lids, brows, lips, colours | colour views and the eye / nose / mouth detail crops | parts, textures |

white_mesh_5's face and variant F are not used (004-F). Head position and the wm5 hair locks are kept.

## 2. Mesh structure (new vs old)

| | variant F (old placeholder) | sheet face (now) |
|---|---|---|
| Skull + face | 15-section head table | one signed-distance surface: cranium ellipsoid + face loft (superellipse sections per row, widths from the wire front) |
| Nose, lips, chin | separate shapes | **the face surface itself**: a centre-line side profile spread sideways (smooth ridge, width per row), plus local reliefs: nose wings, the crease round them, nostrils, cheek, lower cheek, mouth corners, and the lip parting groove |
| Mesh | | cube-sphere grid (n 12) projected on the surface and relaxed; one subdivision over the face front (rows 205-281, to 34 px out: nose, mouth, jaw), a second over the nose and mouth (rows 236-263) |
| Eyes | | exact almond cut (Boolean) in the face; the eye surface follows the face just under the skin; lids, lashes, brows separate |
| Lips | a pasted strip | lip volumes in the surface, tinted by a vertex mask ('sf_lip', used by the bake and not exported: red = lip colour, green = nostril shade, blue = soft parting shade), plus the mouth line: since round 5 a band of the face mesh itself (see §4, round 5) |
| Ears | | cupped plates |

## 3. F2 (nose, mouth, cheeks, chin)

- The nose had been shapes in front of the face with a gap behind them: the meshing stopped on the hidden inner surface
  and the nose came out flat. F2 removed those shapes: root, bridge, tip, wings, philtrum, lips and chin are one surface.
- Stray hair fragments (< 12 vertices, decimation leftovers) are dropped: one hung in front of the nose.
- Review renders set Cycles' shadow-terminator offsets (smooth normals on a coarse mesh shade as streaks in Cycles,
  which the game does not draw). The geometry is unchanged.

## 4. F3 (E-line, mouth, eye spacing), after Reviewer round 1

Round 1 (FAIL) found: the mouth still a pasted line; the lips squashed; no nose wings or nostrils; a V chin and flat
cheeks; the eye a little wide; the model's eye corners read from constants, not the render; a wrong hair count in the
report. All addressed below.

### Round 3 (after Reviewer round 2 FAIL: mouth a dark bar; nose base a wide flat shelf)

- Mouth: the bar (0.57 px deep, 0.8 mm proud of the mesh) is now a hair-thin line (0.10 px deep, 0.12 mm on the mesh),
  tapered at both ends, its depth median-filtered along the line (the corner rays jumped onto the lip edge) and
  stopped at 11.5 px (round 4 found the corner still broken: superseded by round 5 below); a soft darker shade follows the groove (the mask's blue channel).
- Lip tint: in the first round-3 build the mask's colour was read as one luminance value (0.21 R + 0.72 G + 0.07 B),
  so the lips lost most of their colour (Reviewer round 3, blocking). The material now reads each channel separately;
  the lips are tinted again (`face-detail.jpg`, `face-sheet-front.jpg`).
- Nose: the tip ridge is narrower (half width 8.0 / 9.0 px at rows 238 / 242, was 9.5 / 11), the wings sit closer
  in (x 7.2, was 8.6) with a deeper crease, the nostrils are deeper and get a soft dark shade (green channel), so two
  nostril shadows show from the front as in the sheet.
- Eyes: the lash's outer wing is half as long (1.0 px past the corner, was 2.0).
- Hair: the decimation left one quad whose diagonal was another face's edge; the exporter's triangulation made it a
  4-face edge (gate LOD0 non-manifold 1). The hair is now triangulated and coincident vertices welded before the
  non-manifold cleanup (4 faces dropped); the gate is back to 0.

### Round 4 (limited review, FAIL) and round 5 fixes

Round 4 (commit 892f706): lip colour PASS; mouth line FAIL; report FAIL. The round-3 text above said the line was
stopped "inside the corners" and the commit said "ends clean"; that was wrong: the images still showed the line
breaking near one corner (front and 60 deg) with a separate short wedge, notches on its upper edge and a faint dark
smudge outside the corner at 60 deg. Smoothing the line's depth (round 3) only reshaped it.

Cause: the line was a thin tube laid onto the face mesh by ray casts. The face mesh is not mirror-identical (its
triangulation differs left and right); near one corner a triangle stood in front of the tube, so the face hid part of
the line, and the rest showed as a separate wedge.

Round 5 change (method, not a tweak): the face mesh is cut by two horizontal planes along the lip parting
(`sheet_face.py` `seam()`, rows 256.4 +- 0.25 px, out to 16 px); the mouth line (`mouth()`) is the band of the face's
own faces between the cuts, out to 13 px, lifted 0.12 mm along the face normal and closing onto its centre row from
9 px to the corner. The line therefore lies on the lips' own surface everywhere and the face cannot pass in front of
it. Images: `face-mouth.jpg` (60 R, 45 R, front, 45 L, 60 L, hair off / on) and `face-mouth-before-after.jpg`
(round 4 vs round 5, same views): in round 5 the line is continuous with both corners closing, with no wedge or
smudge. This is the build's state; the independent round-5 review decides whether it passes.

Lip colour: round 4 found the tint muted (dusky mauve, a* ~3 above the skin against ~13 on the sheet). The lip colour
is now 0xd27a76 at 0.70 (was 0xc98274 at 0.55): pinker; the mask (red channel only) is unchanged.

### Side profile and E-line (`face-eline.jpg`; + = behind the nose-tip / chin line)

| | nose tip -> chin | upper lip | lower lip | fold under the lip |
|---|---|---|---|---|
| sheet colour | 21.7 back over 37 rows | +1.0 | +1.1 | +4.2 |
| F2 | 13.5 / 27 (the "chin" was the lower lip: the lips stood out past the chin) | -0.2 | -0.7 | +1.3 |
| F3 round 2 | 22.2 / 37 | +0.3 | +0.3 | +2.4 |
| F3 round 3 | 22.0 / 37 | +0.2 | +0.2 | +2.4 |

Model minus colour view, rows 226-277 (px, - = model forward): -2.5, -1.7, -1.0, -0.2, 0.0, +1.0, -0.2, -0.2, -0.2,
+0.2, (256: -5.5), -0.2, -0.7, -0.8, 0.0, +0.3, +1.3, +1.8. Row 256 is the colour view's dark lip parting, which the
silhouette reads as background. Rows 196-223 of the colour view are under hair.

Lip rows: the colour view's lips are front at rows 252 (upper) and 260 (lower), parting 256, the lower lip 5.0 px behind
the upper. The model's profile has the parting at 255 and the lower lip 3.7 px behind the upper (round 2: 3.2); its upper-lip and
philtrum fronts are level (the metric picks row 246), and the lower lip's front is not separable from the parting row
at this mesh density (edges ~1.5 px there). The lips do read as two volumes in front and 3/4 views (`face-detail.jpg`).

### Eyes (`face-eyes.jpg`, corners measured on the render: the eyes' visible pixels)

| | inner gap | eye width | centre distance | gap / width |
|---|---|---|---|---|
| sheet colour front | 30.1 | 29.5 | 59.6 | 1.02 |
| F2 | 16.0 | 36.8 | 52.8 | 0.43 |
| F3 (rounds 2 and 3) | 30.0 | 28.6 | 58.6 | 1.05 |

Left / right eye on the render: 15.2-43.7 / 14.8-43.5 px. Tilt, lids and iris are kept, but the eye is **narrower**:
F2's visible eye was 36.8 px wide, now 28.6 (-22%), the inner corner moved out from 8 to 15 px while the outer corner
stayed at about 44. That is the sheet's eye width (29.5), but it is not "moved, same size": the width change is
part of the F3 spacing fix. The cut runs 13 to 46.3 px (the lids cover ~2.5 px at each end); measured with the lash
line included the eye is about 3 px wider (gap/width ~0.95).

### Front (jaw and chin)

FACE_W rows 256-280 now follow the wire front's half widths (wire: 38.0, 35.0, 31.0, 25.5, 23.0 at rows 256, 260, 264,
268, 270-272; model: 38.2, 35.2, 31.2, 26.5, 23.5): a fuller lower cheek and a broad U chin. The first table tapered
straight to a V (24 at 268, 20 at 272). In `face-review.json` the front rows from 268 down compare the neck and collar,
not the chin.

## 5. Budgets and checks (final build)

| Check | Value | Limit |
|---|---|---|
| LOD0 triangles (body + weapon) | 28,962 | 30,000 |
| LOD1 / LOD2 | 12,443 / 3,309 | 16,000 / 4,500 |
| GLB | 2,785,996 B (14.0 KB margin) | 2,800,000 B |
| Materials / meshes | 1 / 4 | 1 / 4 |
| Hair-mass top / ahoge top | 2.64 / 2.693 m (round 2's build read 2.645: the hair's fit follows the face's nose tip and its decimation varies a little) | +-0.02 |
| LOD0 / LOD1 non-manifold edges | 0 / 0 | 0 |
| Unit tests | 2,639 pass, 0 fail | |

- Triangle budget: head grid 16 -> 12 (the skull is under the hair) with the two face refinements; hair decimation
  target 9,500 (the code default before F) -> 8,000 (F2) -> 7,000 (F3 round 2) -> 6,900 (F3 round 3: the lip tint's texture is 0.3 KB larger; 6,842 tris after the cleanup). The
  lock volumes are the same remesh (same voxel count, 143,514 quads); only the decimation target changed; head
  position unchanged (the hair follows the head's nose tip, as before).
- Hair UV: the hair is one closed piece; its angle-based unwrap came out at a 60-unit spread at some decimation targets
  (GLB 4.6 MB, the whole atlas starved). It now uses a spherical projection (one island, seam at the back;
  `sfchar/bake.py` method 'sphere'). A wide-angle smart projection was tried: 3.7 MB (too many split vertices).
- Gate G4 still fails as before: LOD1 dihedral 24.9 deg (limit 10), LOD1 folds 206.9 (30). These are E2's open items
  (hair and costume), not the face's.

## 6. Images

| File | Content |
|---|---|
| face-sheet-front.jpg / face-sheet-side.jpg | colour, wire, model hair off, hair on, outline overlay (wire magenta / model cyan) |
| face-eline.jpg | side profile, colour view vs model at one scale, both E-lines and lip distances |
| face-eyes.jpg | eye corners and spacing, colour front vs model (corners from the render) |
| face-sheet-q45.jpg | 40 deg, hair on, vs the sheet's 3/4 view |
| face-detail.jpg | eye / nose / mouth close-ups vs the sheet's detail crops |
| face-turn.jpg | hair off and on: front, 45 L, 90 L, 45 R, 90 R, back |
| face-before-after.jpg | round 4 build (892f706) vs the round-5 build, hair off and on: front, 45 L, 90 L, 45 R, 90 R, back |
| face-mouth.jpg | mouth close-ups, round-5 build: 60 R, 45 R, front, 45 L, 60 L, hair off and on |
| face-mouth-before-after.jpg | the same mouth views, round 4 build (892f706) above, round 5 below |
| face-ingame-scale.jpg | at the game camera's size |

Final build record (round 5): `build_character.py warrior_wm4 --body sheet`, then `face_review.py` (before: the
round-4 head dump) and `costume-gate.mjs --id warrior_wm4 --body sheet --no-game`, run 2026-12-15 for the commit that
adds this text; the images and both JSON files in `img/CHARACTER-REBUILD-004/face/` are that run's output (GLB
2,785,996 B). `face-review.json`'s profile and eye values are the same as round 4's (the face shape did not change).

## 7. Open

- The fold under the lower lip is shallower than the colour view's (+2.4 vs +4.2 px), and the lower lip sits 3.7 px
  behind the upper against 5.0: near the mesh's resolution there. Under the chin the profile turns at a corner where
  the sheet curves.
- The GLB has 14.0 KB of margin (2,785,996 of 2,800,000 B): small; any later face or hair change has to stay within
  it.
- The hair's spherical UV has its pole at the crown; the renders show no stretching, but there is no top-down
  texture close-up yet.
- The lip tint follows the mesh's vertices: its edge is soft and slightly uneven in close-up.
- The ears are a little low and inset against the wire.
- Hair: skin shows through gaps in the side hair at cheek level at 45-90 deg R (already in F2; E2 / Stage 4), and
  G4's LOD1 items.
