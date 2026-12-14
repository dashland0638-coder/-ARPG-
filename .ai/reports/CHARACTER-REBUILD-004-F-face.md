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
| Lips | a pasted strip | lip volumes in the surface, tinted by a vertex mask ('sf_lip', used by the bake and not exported), a thin dark parting line ray-cast onto the mesh in the groove |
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

### Side profile and E-line (`face-eline.jpg`; + = behind the nose-tip / chin line)

| | nose tip -> chin | upper lip | lower lip | fold under the lip |
|---|---|---|---|---|
| sheet colour | 21.7 back over 37 rows | +1.0 | +1.1 | +4.2 |
| F2 | 13.5 / 27 (the "chin" was the lower lip: the lips stood out past the chin) | -0.2 | -0.7 | +1.3 |
| F3 | 22.2 / 37 | +0.3 | +0.3 | +2.4 |

Model minus colour view, rows 226-277 (px, - = model forward): -2.5, -1.7, -1.0, -0.2, 0.0, +1.0, -0.2, -0.2, -0.2,
+0.2, (256: -6.0), -0.2, -0.7, -0.8, 0.0, +0.3, +1.3, +1.8. Row 256 is the colour view's dark lip parting, which the
silhouette reads as background. Rows 196-223 of the colour view are under hair.

Lip rows: the colour view's lips are front at rows 252 (upper) and 260 (lower), parting 256, the lower lip 5.0 px behind
the upper. The model's profile has the parting at 255 and the lower lip 3.2 px behind the upper; its upper-lip and
philtrum fronts are level (the metric picks row 246), and the lower lip's front is not separable from the parting row
at this mesh density (edges ~1.5 px there). The lips do read as two volumes in front and 3/4 views (`face-detail.jpg`).

### Eyes (`face-eyes.jpg`, corners measured on the render: the eyes' visible pixels)

| | inner gap | eye width | centre distance | gap / width |
|---|---|---|---|---|
| sheet colour front | 30.1 | 29.5 | 59.6 | 1.02 |
| F2 | 16.0 | 36.8 | 52.8 | 0.43 |
| F3 | 30.0 | 28.6 | 58.6 | 1.05 |

Left / right eye on the render: 15.2-43.7 / 14.8-43.5 px. Shape, tilt, lids and iris unchanged; the cut runs 13 to
46.3 px (the lids cover ~2.5 px at each end).

### Front (jaw and chin)

FACE_W rows 256-280 now follow the wire front's half widths (wire: 38.0, 35.0, 31.0, 25.5, 23.0 at rows 256, 260, 264,
268, 270-272; model: 38.2, 35.2, 31.2, 26.5, 23.5): a fuller lower cheek and a broad U chin. The first table tapered
straight to a V (24 at 268, 20 at 272). In `face-review.json` the front rows from 268 down compare the neck and collar,
not the chin.

## 5. Budgets and checks (final build)

| Check | Value | Limit |
|---|---|---|
| LOD0 triangles (body + weapon) | 29,086 | 30,000 |
| LOD1 / LOD2 | 12,498 / 3,323 | 16,000 / 4,500 |
| GLB | 2,792,820 B | 2,800,000 B |
| Materials / meshes | 1 / 4 | 1 / 4 |
| Hair-mass top / ahoge top | 2.640 / 2.693 m | +-0.02 |
| LOD0 / LOD1 non-manifold edges | 0 / 0 | 0 |
| Unit tests | 2,639 pass, 0 fail | |

- Triangle budget: head grid 16 -> 12 (the skull is under the hair) with the two face refinements; hair decimation
  target 9,500 (the code default before F; 8,500 in E2's build) -> 7,000 (6,886 after the stray fragments). The lock
  volumes are the same remesh; only the decimation target changed.
- Hair UV: the hair is one closed piece; its angle-based unwrap came out at a 60-unit spread at some decimation targets
  (GLB 4.6 MB, the whole atlas starved). It now uses a spherical projection (one island, seam at the back;
  `sfchar/bake.py` method 'sphere'). A wide-angle smart projection was tried: 3.7 MB (too many split vertices).
- Gate G4 still fails as before: LOD1 dihedral 24.8 deg (limit 10), LOD1 folds 209 (30). These are E2's open items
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
| face-before-after.jpg | F2 (before F3) vs F3 |
| face-ingame-scale.jpg | at the game camera's size |

## 7. Open

- The fold under the lower lip is shallower than the colour view's (+2.4 vs +4.2 px), and the lower lip sits 3.2 px
  behind the upper against 5.0: near the mesh's resolution there.
- The lip tint follows the mesh's vertices: its edge is soft and slightly uneven in close-up.
- The ears are a little low and inset against the wire.
- Hair: skin shows through gaps in the side hair at cheek level at 45-90 deg R (already in F2; E2 / Stage 4), and
  G4's LOD1 items.
