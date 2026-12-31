struct Draw {
  transform: mat4x4f, // From the shape's own coordinates to clip space.
  color: vec4f, // Not used here: every corner has its own.
}

@group(0) @binding(0) var<uniform> draw: Draw;

struct Corner {
  @builtin(position) position: vec4f,
  @location(0) color: vec4f, // Premultiplied by its alpha.
}

@vertex
fn vertexMain(
  @location(0) position: vec2f,
  @location(1) color: vec4f,
) -> Corner {
  return Corner(draw.transform * vec4f(position, 0.0, 1.0), color);
}

@fragment
fn fragmentMain(@location(0) color: vec4f) -> @location(0) vec4f {
  return color;
}
