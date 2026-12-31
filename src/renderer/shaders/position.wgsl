struct Draw {
  // From the shape's own coordinates to clip space.
  transform: mat4x4f,
  // Premultiplied, like every color in this renderer.
  color: vec4f,
}

@group(0) @binding(0) var<uniform> draw: Draw;

@vertex
fn vertexMain(@location(0) position: vec2f) -> @builtin(position) vec4f {
  return draw.transform * vec4f(position, 0.0, 1.0);
}
