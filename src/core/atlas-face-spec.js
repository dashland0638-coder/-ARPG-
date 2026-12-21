/* CHARACTER-REBUILD-010: the 3 x 3 expression image of the next-generation face (review model E).
   The order is the one tools/blender/nextgen/facepaint.py paints in (EXPRESSIONS; a unit test compares the two). Pure data. */
export const ATLAS_FACE_COLS = 3;
export const ATLAS_FACE_EXPRESSIONS = Object.freeze([
  'neutral', 'joy', 'surprise',
  'anger', 'sadness', 'determination',
  'closed', 'damage', 'pain',
]);

/* texture offset (glTF UV: v grows downward) of an expression's tile, from the first tile. Unknown = neutral */
export function atlasFaceOffset(name){
  const i = Math.max(0, ATLAS_FACE_EXPRESSIONS.indexOf(name));
  return [(i % ATLAS_FACE_COLS) / ATLAS_FACE_COLS, Math.floor(i / ATLAS_FACE_COLS) / ATLAS_FACE_COLS];
}
