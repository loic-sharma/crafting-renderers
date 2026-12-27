struct Draw {
  color: vec4f, // Premultiplied by its alpha.
  size: vec2f,  // Drawing area, in logical units.
}

@group(0) @binding(0) var<uniform> draw: Draw;

@fragment
fn fragmentMain(
  @builtin(position) pixel: vec4f,
) -> @location(0) vec4f {
  return draw.color;
}
