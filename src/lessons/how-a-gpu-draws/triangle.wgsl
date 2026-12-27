// The width and height of the drawing area in logical units.
const SIZE = 400.0;

@vertex
fn vertexMain(@location(0) corner: vec2f) -> @builtin(position) vec4f {
  // The GPU's own coordinates run from -1 to 1, with y pointing up.
  let clip = corner / SIZE * 2.0 - 1.0;
  return vec4f(clip.x, -clip.y, 0.0, 1.0);
}
