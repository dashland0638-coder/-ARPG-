# CHARACTER-REBUILD-004-F / F2 / F3: the swordsman's face from the sheet

Work model only: `build_character.py warrior_wm4 --body sheet` writes `art/characters/warrior/rebuild/` (git-ignored).
The game, `BUILD.warrior` and the shipped GLB are unchanged. PR #171 stays a draft.

Images: `.ai/reports/img/CHARACTER-REBUILD-004/face/`; numbers: `face-review.json`, `face-gate.json` there.

## 1. Sources

| What | Source | Use |
|---|---|---|
| Skull, face outline, front widths | swordsman sheet 4, wire head front / side | shape (the printed ratios disagree with the drawing: not used) |
| Nose bridge and everything below the nose (F3) | sheet 4 colour side view, scaled into wire px about the eye row and nose tip (x1.31) | side profile |
| Eye corners (F3) | sheet 4 colour front: inner 11.5 / outer 34.0 colour px off the centre line (both eyes averaged) | eye spacing |
| Iris, lids, brows, colours | colour views and the eye / nose / mouth detail crops | parts, textures |

white_mesh_5's face and variant F are not used (004-F). Head position and hair (wm5) are kept.

## 2. Mesh structure (new vs old)

| | variant F (old placeholder) | sheet face (now) |
|---|---|---|
| Skull + face | 15-section head table | one signed-distance surface: cranium ellipsoid + face loft (superellipse sections per row, from the wire outline) |
| Nose, lips, chin | separate shapes | **the face surface itself** (F2): a centre-line side profile spread sideways (smooth ridge, width per row), plus local reliefs for the nose wings and cheeks; no shapes added on the face |
| Mesh | | cube-sphere grid projected on the surface, relaxed; one subdivision over the nose / mouth / chin (the base grid was ~1.5 cm, too coarse for a 4 cm nose) |
| Eyes | | exact almond cut (Boolean) in the face; the eye surface follows the face just under the skin (no ball poking through); lids, lashes, brows separate |
| Ears, mouth line | | cupped plates; a thin tapered mouth line |

## 3. F2 (nose, mouth, cheeks, chin)

- The nose had been three shapes in front of the face with a gap behind them: the meshing stopped on the hidden
  inner surface and the nose came out flat. F2 removed those shapes: root, bridge, tip, wings, philtrum, lips and
  chin are all one surface.
- Stray hair fragments (< 12 vertices, decimation leftovers) are dropped: one hung in front of the nose.
- The review renders set Cycles' shadow-terminator offsets: smooth normals on a coarse mesh shade as streaks in
  Cycles (the game does not draw these). The geometry is unchanged.

## 4. F3 (E-line, mouth, eye spacing)

The F2 profile was traced off the wire side view. Measured against the colour side view, the model's lips and the
fold under them were 3-9 px further forward than the colour view's. The colour view is the design, so it now sets the
bridge and everything below the nose.

E-line (nose tip to chin, `face-eline.jpg`, wire px, + = behind the line):

| | nose tip -> chin | upper lip | lower lip | fold under the lip |
|---|---|---|---|---|
| sheet colour | 21.7 back over 37 rows | +1.0 | +1.1 | +4.2 |
| F2 | 13.5 / 27 (the "chin" point was the lower lip: the lips stuck out past the chin) | -0.2 | -0.7 | +1.3 |
| F3 | 21.7 / 36 | +1.5 | +1.1 | +2.0 |

Profile, model minus colour view (px; - = model forward), rows 226-277: -2.5, -1.7, -1.0, -0.2, 0.0, +1.2, -0.8,
-1.2, -0.3, +1.0, (256: -6.5, the colour view's dark lip parting reads as background), +0.2, -0.3, -1.5, -1.2, -0.2,
+1.0, +4.0. Rows 196-223 of the colour view are hidden by hair.

Eyes (`face-eyes.jpg`, wire px):

| | inner gap | eye width | centre distance | gap / width |
|---|---|---|---|---|
| sheet colour front | 30.1 | 29.5 | 59.6 | 1.02 |
| F2 | 16.0 | 36.8 | 52.8 | 0.43 |
| F3 | 28.0 | 31.9 | 59.9 | 0.88 |

The F2 eyes reached 8 px from the centre line against the sheet's 15; the outer corners already matched. F3 moves the
inner corner out (eye 14-46 px), height 19 -> 18.5, the socket and brows with it. Shape, tilt, lids and iris are
unchanged. Gap / width stays a little under the sheet's (0.88 vs 1.02): matching it fully would make the eye narrower
than the shape kept from F/F2.

## 5. Budgets and checks (F3 build)

| Check | Value | Limit |
|---|---|---|
| LOD0 triangles (body + weapon) | 29,186 | 30,000 |
| LOD1 / LOD2 | 12,543 / 3,334 | 16,000 / 4,500 |
| GLB | 2,776,000 B | 2,800,000 B |
| Materials / meshes | 1 / 4 | 1 / 4 |
| Hair-mass top / ahoge top | 2.640 / 2.693 m | +-0.02 |
| Unit tests | 2,639 pass, 0 fail | |

- Head grid 16 -> 14 and hair 8,800 -> 8,000 triangles (7,867 after the stray fragments) to fit the face refinement
  in the budget. The hair's lock volumes are unchanged; only the decimation target changed.
- Gate G4 (`face-gate.json`) still fails as before E2/F: LOD1 dihedral 25.2 deg (limit 10), LOD1 folds 218.9 (30),
  LOD0 non-manifold 2 and LOD1 1 (limit 0). The non-manifold edges are in the hair (x 0.14-0.24 m, wider than the
  head's 0.154); the head parts have none. These are E2's open items, not the face's.

## 6. Images

| File | Content |
|---|---|
| face-sheet-front.jpg / face-sheet-side.jpg | colour, wire, model hair off, hair on, outline overlay (wire magenta / model cyan) |
| face-eline.jpg | side profile, colour view vs model at one scale, both E-lines and lip distances |
| face-eyes.jpg | eye corners and spacing, colour front vs model |
| face-sheet-q45.jpg | 40 deg, hair on, vs the sheet's 3/4 view |
| face-detail.jpg | eye / nose / mouth close-ups vs the sheet's detail crops |
| face-turn.jpg | hair off and on: front, 45 L, 90 L, 45 R, 90 R, back |
| face-before-after.jpg | F2 (before F3) vs F3 |
| face-ingame-scale.jpg | at the game camera's size |

## 7. Open

- The fold under the lower lip is shallower than the colour view's (+2.0 vs +4.2 px).
- The ears are a little low and inset against the wire (front outline).
- The mouth is a line (no lip colour): the lips have shape but no tint yet.
- Hair: G4 items above; the back hair's large flowing locks are Stage 4.
