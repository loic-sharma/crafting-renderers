struct Draw {
  // Premultiplied, like every color in this renderer.
  color: vec4f,
  // Size of the drawing area in logical units.
  size: vec2f,
}

@group(0) @binding(0) var<uniform> draw: Draw;

@vertex
fn vertexMain(@location(0) position: vec2f) -> @builtin(position) vec4f {
  // Logical units have y pointing down; clip space has y pointing up.
  let clip = position / draw.size * 2.0 - 1.0;
  return vec4f(clip.x, -clip.y, 0.0, 1.0);
}
