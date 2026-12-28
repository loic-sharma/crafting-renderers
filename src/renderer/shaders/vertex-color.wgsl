struct Draw {
  color: vec4f, // Not used here: every corner has its own.
  size: vec2f,  // Drawing area, in logical units.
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
  let clip = position / draw.size * 2.0 - 1.0;
  return Corner(vec4f(clip.x, -clip.y, 0.0, 1.0), color);
}

@fragment
fn fragmentMain(@location(0) color: vec4f) -> @location(0) vec4f {
  return color;
}
